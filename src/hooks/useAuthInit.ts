import { useEffect } from "react";
import { ws } from "../services/websocket";
import { useAppDispatch } from "./useAppRedux";
import { loginFailure, loginSuccess, logout, setCheckingAuth } from "../store/slices/authSlice";
import type { WsResponse } from "../types/chat";

export function useAuthInit() {
    const dispatch = useAppDispatch();

    useEffect(() => {
        const savedUser = localStorage.getItem("username");
        const savedCode = localStorage.getItem("reLoginCode");

        if (!savedUser || !savedCode) {
            dispatch(setCheckingAuth(false));
            return;
        }

        let settled = false;

        const timeoutTimer = setTimeout(() => {
            if (!settled) {
                settled = true;
                dispatch(loginFailure("Không thể tự động kết nối lại, vui lòng đăng nhập lại"));
            }
        }, 6000);

        const onMessage = (res: WsResponse) => {
            if (settled) return;

            if (res.event === "RE_LOGIN") {
                settled = true;
                clearTimeout(timeoutTimer);

                if (res.status === "success" && res.data) {
                    const username = localStorage.getItem("username") || "";
                    const newCode = res.data.RE_LOGIN_CODE;

                    if (newCode) {
                        localStorage.setItem("reLoginCode", newCode);
                    }

                    dispatch(
                        loginSuccess({
                            username: username,
                            reLoginCode: newCode || "",
                        })
                    );
                } else {
                    localStorage.removeItem("username");
                    localStorage.removeItem("reLoginCode");
                    dispatch(logout());
                }
            } else if (res.event === "AUTH" && res.status === "error") {
                settled = true;
                clearTimeout(timeoutTimer);
                localStorage.removeItem("username");
                localStorage.removeItem("reLoginCode");
                dispatch(logout());
            }
        };

        ws.addMessageListener(onMessage);

        const sendTimer = setTimeout(() => {
            ws.send("RE_LOGIN", {
                user: savedUser,
                code: savedCode,
            });
        }, 0);

        return () => {
            clearTimeout(sendTimer);
            clearTimeout(timeoutTimer);
            ws.removeMessageListener(onMessage);
        };
    }, [dispatch]);
}