const GOOGLE_SDK_URL = "https://accounts.google.com/gsi/client";
const FACEBOOK_SDK_URL = "https://connect.facebook.net/en_US/sdk.js";

const scriptPromises = new Map();

function loadScript(src, id) {
  if (scriptPromises.has(id)) {
    return scriptPromises.get(id);
  }

  const promise = new Promise((resolve, reject) => {
    const existing = document.getElementById(id);
    if (existing) {
      resolve();
      return;
    }

    const script = document.createElement("script");
    script.id = id;
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromises.delete(id);
      reject(new Error(`Không thể tải SDK từ ${src}`));
    };
    document.head.appendChild(script);
  });

  scriptPromises.set(id, promise);
  return promise;
}

function getEnvKey(name, placeholderPrefix) {
  const value = (import.meta.env[name] || "").trim();
  if (!value || value.startsWith(placeholderPrefix)) {
    return "";
  }
  return value;
}

export function useSocialAuth() {
  async function loginWithGoogle() {
    const clientId = getEnvKey("VITE_GOOGLE_CLIENT_ID", "your_google_client_id");
    if (!clientId) {
      throw new Error(
        "Chưa cấu hình VITE_GOOGLE_CLIENT_ID trong file .env"
      );
    }

    await loadScript(GOOGLE_SDK_URL, "google-gsi-sdk");

    const googleAccounts = window.google?.accounts?.oauth2;
    if (!googleAccounts) {
      throw new Error("Google Identity Services chưa sẵn sàng");
    }

    const tokenResponse = await new Promise((resolve, reject) => {
      const tokenClient = googleAccounts.initTokenClient({
        client_id: clientId,
        scope: "openid email profile",
        callback: (response) => {
          if (response?.error) {
            reject(new Error(response.error_description || response.error));
            return;
          }
          if (!response?.access_token) {
            reject(new Error("Không nhận được access token từ Google"));
            return;
          }
          resolve(response);
        },
        error_callback: (err) => {
          reject(
            new Error(err?.message || "Đăng nhập Google bị hủy hoặc thất bại")
          );
        },
      });

      tokenClient.requestAccessToken({ prompt: "select_account" });
    });

    const userInfoRes = await fetch(
      "https://www.googleapis.com/oauth2/v3/userinfo",
      {
        headers: {
          Authorization: `Bearer ${tokenResponse.access_token}`,
        },
      }
    );

    if (!userInfoRes.ok) {
      throw new Error("Không thể lấy thông tin tài khoản Google");
    }

    const profile = await userInfoRes.json();

    return {
      token: tokenResponse.access_token,
      user: {
        id: profile.sub,
        name: profile.name,
        email: profile.email,
        avatar: profile.picture,
        provider: "google",
      },
    };
  }

  async function loginWithFacebook() {
    const appId = getEnvKey("VITE_FACEBOOK_APP_ID", "your_facebook_app_id");
    if (!appId) {
      throw new Error(
        "Chưa cấu hình VITE_FACEBOOK_APP_ID trong file .env"
      );
    }

    await loadScript(FACEBOOK_SDK_URL, "facebook-jssdk");

    if (!window.FB) {
      throw new Error("Facebook SDK chưa sẵn sàng");
    }

    window.FB.init({
      appId,
      cookie: true,
      xfbml: false,
      version: "v21.0",
    });

    const authResponse = await new Promise((resolve, reject) => {
      window.FB.login(
        (response) => {
          if (response?.authResponse?.accessToken) {
            resolve(response.authResponse);
          } else {
            reject(new Error("Đăng nhập Facebook bị hủy hoặc thất bại"));
          }
        },
        { scope: "public_profile" }
      );
    });

    const profile = await new Promise((resolve, reject) => {
      window.FB.api(
        "/me",
        { fields: "id,name,email,picture.type(large)" },
        (res) => {
          if (!res || res.error) {
            reject(
              new Error(
                res?.error?.message || "Không thể lấy thông tin từ Facebook"
              )
            );
            return;
          }
          resolve(res);
        }
      );
    });

    return {
      token: authResponse.accessToken,
      user: {
        id: profile.id,
        name: profile.name,
        email: profile.email || "",
        avatar: profile.picture?.data?.url || "",
        provider: "facebook",
      },
    };
  }

  return {
    loginWithGoogle,
    loginWithFacebook,
  };
}
