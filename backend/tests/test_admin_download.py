from sqlmodel import Session
from app.core.db import engine
from tests.conftest import make_user, login, upload_ready

def test_admin_management(client, alice, samples):
    u, password = make_user()
    with Session(engine) as s:
        u.is_admin = True
        s.add(u); s.commit(); s.refresh(u)
    admin = login(client, u.email, password)
    assert client.get('/api/v1/admin/users').status_code == 401
    assert client.get('/api/v1/admin/users', headers=alice).status_code == 403
    assert client.post('/api/v1/admin/users', headers=alice, json={'email':'friend@example.com'}).status_code == 403
    created = client.post('/api/v1/admin/users', headers=admin, json={'email':' NEW@example.com ', 'full_name':'朋友'})
    assert created.status_code == 201
    assert created.headers['cache-control'] == 'no-store'
    data = created.json(); uid = data['user']['id']; temp = data['temporary_password']
    assert data['user']['must_change_password'] and not data['user']['is_admin']
    assert client.post('/api/v1/admin/users', headers=admin, json={'email':'new@example.com'}).status_code == 409
    assert client.post('/api/v1/admin/users', headers=admin, json={'email':'bad'}).status_code == 422
    assert client.post('/api/v1/admin/users', headers=admin, json={'email':'other@example.com','is_admin':True}).status_code == 422
    member = login(client, 'new@example.com', temp)
    assert client.get('/api/v1/shelf', headers=member).status_code == 403
    changed = client.post('/api/v1/users/me/password', headers=member, json={'current_password':temp,'new_password':'new-password-123'})
    member = {'Authorization': 'Bearer '+changed.json()['access_token']}
    path = f'/api/v1/admin/users/{uid}'
    assert client.patch(path, headers=admin, json={'is_active':False}).status_code == 200
    assert client.get('/api/v1/users/me', headers=member).status_code == 401
    assert client.patch(path, headers=admin, json={'is_active':True}).status_code == 200
    member = login(client,'new@example.com','new-password-123')
    reset = client.post(path+'/reset-password', headers=admin)
    assert reset.status_code == 200 and reset.json()['user']['must_change_password']
    assert client.get('/api/v1/users/me', headers=member).status_code == 401
    assert client.patch(f'/api/v1/admin/users/{u.id}', headers=admin, json={'is_active':False}).status_code == 400
    assert client.post(path+'/reset-password', headers=alice).status_code == 403

def test_public_download(client, alice, bob, samples):
    for filename in ['示例文本书.pdf','示例中文.epub','示例UTF8.txt']:
        src = samples / filename
        book = upload_ready(client, alice, src)
        base = f"/api/v1/books/{book['id']}"
        assert client.get(base+'/download').status_code == 401
        assert client.get(base+'/download', headers=bob).status_code == 404
        assert client.get(base+'/download', headers=alice).status_code == 404
        client.patch(base, headers=alice, json={'visibility':'public'})
        result = client.get(base+'/download', headers=bob)
        assert result.status_code == 200 and result.content == src.read_bytes()
        assert result.headers['content-disposition'].startswith('attachment;')
        client.patch(base, headers=alice, json={'visibility':'private'})
        assert client.get(base+'/download', headers=bob).status_code == 404
        client.delete(base, headers=alice)
        assert client.get(base+'/download', headers=bob).status_code == 404
