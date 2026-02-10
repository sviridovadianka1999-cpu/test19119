import { useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { api, setToken } from "./api";
import { getTelegramInitData, initTelegramUi, registerBackButton } from "./telegram";
import Home from "./pages/Home";
import BookingFlow from "./pages/BookingFlow";
import Afisha from "./pages/Afisha";
import Loyalty from "./pages/Loyalty";
import Menu from "./pages/Menu";
import Promotions from "./pages/Promotions";
import BanquetLead from "./pages/BanquetLead";
import Feedback from "./pages/Feedback";
import Admin from "./pages/Admin";
import PostDetails from "./pages/PostDetails";
import Posts from "./pages/Posts";

export default function App() {
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    initTelegramUi();
    const initData = getTelegramInitData();
    const devUser = initData ? undefined : { id: 1001, first_name: "Guest" };
    api
      .authTelegram(initData, devUser)
      .then((data) => {
        setToken(data.token);
        localStorage.setItem("token", data.token);
        setReady(true);
      })
      .catch((error) => {
        setAuthError(error.message);
        setReady(true);
      });
  }, []);

  useEffect(() => {
    const handler = () => {
      if (location.pathname === "/") {
        window.Telegram?.WebApp?.close?.();
        return;
      }
      navigate(-1);
    };
    return registerBackButton(handler);
  }, [location.pathname, navigate]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const section = params.get("section");
    if (section) {
      navigate(`/${section}`, { replace: true });
    }
  }, [location.search, navigate]);

  const content = useMemo(() => {
    if (!ready) {
      return (
        <div className="container">
          <div className="card">Загружаем Mini App…</div>
        </div>
      );
    }
    if (authError) {
      return (
        <div className="container">
          <div className="card">Не удалось авторизоваться: {authError}</div>
        </div>
      );
    }
    return (
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/booking" element={<BookingFlow />} />
        <Route path="/afisha" element={<Afisha />} />
        <Route path="/posts" element={<Posts />} />
        <Route path="/posts/:id" element={<PostDetails />} />
        <Route path="/loyalty" element={<Loyalty />} />
        <Route path="/menu" element={<Menu />} />
        <Route path="/promotions" element={<Promotions />} />
        <Route path="/banquet" element={<BanquetLead />} />
        <Route path="/feedback" element={<Feedback />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }, [ready, authError]);

  return <div className="app">{content}</div>;
}
