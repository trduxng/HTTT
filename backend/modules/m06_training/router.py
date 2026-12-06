from fastapi import APIRouter

router = APIRouter(prefix="/api/m06", tags=["M06 - Luyện tập (MB06-07)"])


@router.get("/ping")
def ping():
    return {"module": "m06_training", "owner": "TV3 - Trần Tuấn Dũng", "status": "ready"}
