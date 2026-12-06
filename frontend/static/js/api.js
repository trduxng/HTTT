/**
 * Helper gọi API nội bộ (100% offline, không phụ thuộc thư viện ngoài).
 */
const HtttApi = {
  tokenKey: "httt_access_token",
  userKey: "httt_current_user",

  getToken() {
    return localStorage.getItem(this.tokenKey) || "";
  },

  setSession(token, userObj) {
    localStorage.setItem(this.tokenKey, token);
    localStorage.setItem(this.userKey, JSON.stringify(userObj || {}));
  },

  clearSession() {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
  },

  getUser() {
    try {
      return JSON.parse(localStorage.getItem(this.userKey) || "null");
    } catch {
      return null;
    }
  },

  async request(path, options = {}) {
    const headers = Object.assign(
      { "Content-Type": "application/json" },
      options.headers || {}
    );
    const token = this.getToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    if (options.body instanceof FormData) {
      delete headers["Content-Type"];
    }
    const resp = await fetch(path, Object.assign({}, options, { headers }));
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.detail || `Lỗi HTTP ${resp.status}`);
    }
    return data;
  },
};

window.HtttApi = HtttApi;
