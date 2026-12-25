/**
 * @file Routes. Operations pages require a token; the server checks it again.
 *
 * Connected to: rendered by `main.tsx`; mounts the pages.
 */
import { Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { token } from "./api";
import ConversationDetails from "./pages/ConversationDetails";
import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";

const Private = ({ children }: { children: ReactNode }) => (token.get() ? children : <Navigate to="/login" replace />);

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/ops" element={<Private><Dashboard /></Private>} />
      <Route path="/ops/conversations/:id" element={<Private><ConversationDetails /></Private>} />
      <Route path="*" element={<Navigate to="/ops" replace />} />
    </Routes>
  );
}
