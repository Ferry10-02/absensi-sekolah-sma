import { ToastViewport } from "@/components/shared/toast-viewport";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, ThemeProvider, ToastProvider } from "@/contexts";
import { I18nProvider } from "@/i18n";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import { BrowserRouter } from "react-router";
import App from "./App.tsx";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <HelmetProvider>
              <I18nProvider>
                <TooltipProvider>
                  <App />
                  <ToastViewport />
                </TooltipProvider>
              </I18nProvider>
            </HelmetProvider>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
