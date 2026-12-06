from fastapi import APIRouter

router = APIRouter(prefix="/api/m02", tags=["M02 - Danh mục K01-K05 & BANCHAM"])


@router.get("/ping")
def ping():
    return {"module": "m02_catalog", "owner": "TV1 - Đào Việt Toàn", "status": "ready"}
