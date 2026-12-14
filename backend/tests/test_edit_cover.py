from io import BytesIO

from PIL import Image

from tests.conftest import upload_ready


def test_edit_cover(client, alice, bob, samples):
    book = upload_ready(client, alice, samples / "示例文本书.pdf")
    base = "/api/v1/books/" + book["id"]
    original = client.get(base + "/cover", headers=alice).content
    data = {"title": " 新书名 ", "author": "作者"}
    buf = BytesIO()
    Image.new("RGBA", (1200, 1600), "red").save(buf, "PNG")
    files = {"cover": ("test.png", buf.getvalue(), "image/png")}

    def edit(headers, **kw):
        return client.put(base + "/details", headers=headers, data=data, **kw)

    assert edit(bob, files=files).status_code == 404
    assert edit(alice, files={"cover": ("x.png", b"bad")}).status_code == 422
    assert client.get(base, headers=alice).json()["title"] == book["title"]
    updated = edit(alice, files=files).json()
    assert updated["title"] == "新书名" and updated["cover_version"]
    assert edit(alice).json()["cover_version"] == updated["cover_version"]
    cover = client.get(base + "/cover", headers=alice)
    assert Image.open(BytesIO(cover.content)).size == (900, 1200)
    assert client.get(base + "/cover", headers=bob).status_code == 404
    data["reset_cover"] = "true"
    assert edit(alice).json()["cover_version"] is None
    assert client.get(base + "/cover", headers=alice).content == original
