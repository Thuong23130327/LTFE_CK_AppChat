import { useEffect } from "react";
import { ws } from "../services/websocket";
import { useAppSelector } from "./useAppRedux";
import { WS_EVENTS, type WsResponse } from "../types/chat";

function playTing() {
    try {
        const ctx = new window.AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = 800;
        gain.gain.value = 0.08;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
    } catch {
        return;
    }
}

export function useMessageNotification() {
    const { username, isAuthenticated } = useAppSelector((state) => state.auth);

    useEffect(() => {
        const handleVisibility = () => {
            if (!document.hidden) {
                document.title = "ltfe-ck-appchat";
            }
        };

        document.addEventListener("visibilitychange", handleVisibility);
        return () => {
            document.removeEventListener("visibilitychange", handleVisibility);
        };
    }, []);

    useEffect(() => {
        if (!isAuthenticated) return;

        const onMessage = (res: WsResponse) => {
            if (res.event === WS_EVENTS.SEND_CHAT && res.status === "success" && res.data) {
                const sender = res.data.name || res.data.user;
                if (sender && sender !== username) {
                    playTing();
                    if (document.hidden) {
                        document.title = `(${sender}) Tin nhắn mới!`;
                    }
                }
            }
        };

        ws.addMessageListener(onMessage);
        return () => {
            ws.removeMessageListener(onMessage);
        };
    }, [isAuthenticated, username]);
}