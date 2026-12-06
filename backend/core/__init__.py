from .auth_dep import CurrentUser, get_current_user, get_scope_unit_ids, require_permission
from .audit import log_access, log_change, verify_audit_chain
from .crypto import (
    compute_ketqua_integrity,
    compute_phieucham_integrity,
    create_access_token,
    decode_access_token,
    decrypt_aes,
    encrypt_aes,
    hash_file_sha256,
    hash_password,
    hash_sha256,
    make_pseudonym,
    mask_cadet_display,
    verify_password,
)
from .db import get_connection, get_db, init_db, rows_to_dicts

__all__ = [
    "CurrentUser",
    "get_current_user",
    "get_scope_unit_ids",
    "require_permission",
    "log_access",
    "log_change",
    "verify_audit_chain",
    "compute_ketqua_integrity",
    "compute_phieucham_integrity",
    "create_access_token",
    "decode_access_token",
    "decrypt_aes",
    "encrypt_aes",
    "hash_file_sha256",
    "hash_password",
    "hash_sha256",
    "make_pseudonym",
    "mask_cadet_display",
    "verify_password",
    "get_connection",
    "get_db",
    "init_db",
    "rows_to_dicts",
]
