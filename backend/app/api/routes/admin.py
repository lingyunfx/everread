"""管理员用户管理；不开放注册，也不允许通过此接口提升角色。"""
import secrets
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, ConfigDict, field_validator
from email_validator import validate_email, EmailNotValidError
from sqlalchemy.exc import IntegrityError
from sqlmodel import select

from app.api.deps import CurrentUser, SessionDep
from app.core.security import hash_password
from app.models import User

router = APIRouter(prefix='/admin/users', tags=['admin'])

def require_admin(user: CurrentUser) -> User:
    if not user.is_admin:
        raise HTTPException(403, '仅管理员可以管理用户')
    return user

Admin = Annotated[User, Depends(require_admin)]

class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    email: str
    full_name: str | None
    is_active: bool
    is_admin: bool
    must_change_password: bool

class CreateUser(BaseModel):
    model_config = ConfigDict(extra='forbid')
    email: str = Field(max_length=254)
    full_name: str | None = Field(default=None, max_length=100)

    @field_validator('email')
    @classmethod
    def email_valid(cls, value: str) -> str:
        try:
            return validate_email(value.strip().lower(), check_deliverability=False, test_environment=True).normalized
        except EmailNotValidError as exc:
            raise ValueError('邮箱格式不正确') from exc

class ActiveUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    is_active: bool

class Credentials(BaseModel):
    user: UserSummary
    temporary_password: str

@router.get('', response_model=list[UserSummary])
def list_users(admin: Admin, session: SessionDep):
    return session.exec(select(User).order_by(User.created_at)).all()

@router.post('', response_model=Credentials, status_code=201)
def create_user(body: CreateUser, admin: Admin, session: SessionDep, response: Response):
    password = secrets.token_urlsafe(12)
    user = User(email=body.email, full_name=body.full_name, hashed_password=hash_password(password), must_change_password=True)
    session.add(user)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(409, '邮箱已存在') from None
    session.refresh(user)
    response.headers['Cache-Control'] = 'no-store'
    return Credentials(user=UserSummary.model_validate(user), temporary_password=password)

def managed_user(session, user_id, admin):
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(404, '用户不存在')
    if user.id == admin.id or user.is_admin:
        raise HTTPException(400, '此页面仅管理普通成员；管理员请使用账号设置或命令行')
    return user

@router.patch('/{user_id}', response_model=UserSummary)
def set_active(user_id: uuid.UUID, body: ActiveUpdate, admin: Admin, session: SessionDep):
    user = managed_user(session, user_id, admin)
    if user.is_active != body.is_active:
        user.is_active = body.is_active
        user.token_version += 1
        session.add(user)
        session.commit()
        session.refresh(user)
    return user

@router.post('/{user_id}/reset-password', response_model=Credentials)
def reset_password(user_id: uuid.UUID, admin: Admin, session: SessionDep, response: Response):
    user = managed_user(session, user_id, admin)
    password = secrets.token_urlsafe(12)
    user.hashed_password = hash_password(password)
    user.must_change_password = True
    user.token_version += 1
    session.add(user)
    session.commit()
    session.refresh(user)
    response.headers['Cache-Control'] = 'no-store'
    return Credentials(user=UserSummary.model_validate(user), temporary_password=password)
