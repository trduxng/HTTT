from fastapi import APIRouter

router = APIRouter(prefix="/api/m04", tags=["M04 - Danh sách (MB02), Chấm điểm & Minh chứng"])


@router.get("/ping")
def ping():
    return {"module": "m04_scoring", "owner": "TV3 - Trần Tuấn Dũng", "status": "ready"}
