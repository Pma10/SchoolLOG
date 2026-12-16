import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import Toaster from "./components/Toaster";
import { captureInstallPrompt } from "./lib/install";
import { installSprings } from "./lib/spring";
import { getTheme, setTheme } from "./lib/theme";
import "./tokens.css";
import "./styles.css";

setTheme(getTheme());
installSprings();
captureInstallPrompt();
// iOS Safari는 터치 리스너가 있어야 :active(눌림)가 바로 보인다
document.addEventListener("touchstart", () => {}, { passive: true });

// 앱 껍데기를 저장해 오프라인에서도 열리게 한다 (개발 서버에서는 등록하지 않는다)
if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
      <Toaster />
    </BrowserRouter>
  </StrictMode>,
);
