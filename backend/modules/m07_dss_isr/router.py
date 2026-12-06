from fastapi import APIRouter

router = APIRouter(prefix="/api/m07", tags=["M07 - Báo cáo (MB08-09), DSS (QD1-QD6) & ISR"])


@router.get("/ping")
def ping():
    return {"module": "m07_dss_isr", "owner": "TV2 - Dương Công Lương", "status": "ready"}
