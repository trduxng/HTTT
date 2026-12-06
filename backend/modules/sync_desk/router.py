from fastapi import APIRouter

router = APIRouter(prefix="/api/sync", tags=["Đồng bộ lô từ Bàn chấm Offline"])


@router.get("/ping")
def ping():
    return {"module": "sync_desk", "owner": "TV3 - Trần Tuấn Dũng", "status": "ready"}
