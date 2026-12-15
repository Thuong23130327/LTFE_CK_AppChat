import { useState, useEffect } from "react";
import { ws } from "../../services/websocket";
import { useAppDispatch, useAppSelector } from "../../hooks/useAppRedux";
import { loginSuccess, loginFailure } from "../../store/slices/authSlice";
import type { WsResponse } from "../../types/chat";
import "./AuthForm.css";

interface Props {
    onSwitchToRegister: () => void;
}

export function LoginForm({ onSwitchToRegister }: Props) {
    const [showPassword, setShowPassword] = useState(false);
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);

    const dispatch = useAppDispatch();
    const { error } = useAppSelector((state) => state.auth);

    useEffect(() => {
        const onMessage = (res: WsResponse) => {
            if (res.event === "LOGIN") {
                setLoading(false);
                if (res.status === "success" && res.data) {
                    dispatch(
                        loginSuccess({
                            username: username.trim(),
                            reLoginCode: res.data.RE_LOGIN_CODE,
                        })
                    );
                } else {
                    dispatch(loginFailure(res.mes || "Đăng nhập thất bại"));
                }
            }
        };

        ws.addMessageListener(onMessage);
        return () => {
            ws.removeMessageListener(onMessage);
        };
    }, [dispatch, username]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!username.trim() || !password) {
            dispatch(loginFailure("Vui lòng nhập đầy đủ thông tin"));
            return;
        }

        setLoading(true);
        ws.send("LOGIN", { user: username.trim(), pass: password });
    };

    return (
        <div className="auth-container">
            <h2 className="auth-title">Đăng nhập</h2>

            {error && <p className="auth-error">{error}</p>}

            <form onSubmit={handleSubmit}>
                <div className="auth-form-group">
                    <label>Tên đăng nhập</label>
                    <input
                        type="text"
                        className="auth-input"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                    />
                </div>

                <div className="auth-form-group">
                    <label>Mật khẩu</label>
                    <input
                        type={showPassword ? "text" : "password"} className="auth-input"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </div>

                <div style={{ marginBottom: "12px", fontSize: "13px" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                        <input
                            type="checkbox"
                            checked={showPassword}
                            onChange={(e) => setShowPassword(e.target.checked)}
                        />
                        Hiện mật khẩu
                    </label>
                </div>

                <button type="submit" disabled={loading} className="auth-button login">
                    {loading ? "Đang xử lý..." : "Đăng nhập"}
                </button>
            </form>

            <p className="auth-switch">
                Chưa có tài khoản?{" "}
                <span onClick={onSwitchToRegister} className="auth-link">
                    Đăng ký
                </span>
            </p>
        </div>
    );
}