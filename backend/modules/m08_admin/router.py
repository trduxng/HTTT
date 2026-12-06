from fastapi import APIRouter

router = APIRouter(prefix="/api/m08", tags=["M08 - Quản trị, Nhật ký & Toàn vẹn"])


@router.get("/ping")
def ping():
    return {"module": "m08_admin", "owner": "TV1 - Đào Việt Toàn", "status": "ready"}
