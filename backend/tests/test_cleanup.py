import uuid
from unittest.mock import patch

from app.services import storage
from tests.conftest import upload_ready


def test_failed_delete_is_retried_without_losing_notes(client, alice, samples):
    book = upload_ready(client, alice, samples / "示例UTF8.txt")
    book_id = book['id']
    directory = storage.book_dir(uuid.UUID(book_id))
    note = client.post(f'/api/v1/books/{book_id}/notes', headers=alice, json={'body': '保留我的笔记'}).json()
    with patch.object(storage.shutil, 'rmtree', side_effect=PermissionError('busy')):
        response = client.delete(f'/api/v1/books/{book_id}', headers=alice)
        assert response.status_code == 200
        storage.cleanup_deleted_books()
        assert directory.exists()
    storage.cleanup_deleted_books()
    assert not directory.exists()
    storage.cleanup_deleted_books()  # 重复执行安全
    notes = client.get(f'/api/v1/books/{book_id}/notes', headers=alice).json()
    assert any(n['id'] == note['id'] for n in notes)
