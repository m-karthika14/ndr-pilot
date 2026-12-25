/**
 * @file Routes. Operations pages require a token; the server checks it again.
 *
 * Connected to: rendered by `main.tsx`; mounts the pages.
 */
import { Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { token } from "./api";
import ConversationDetails from "./pages/ConversationDetails";
import CustomerChat from "./pages/CustomerChat";
import Dashboard from "./pages/Dashboard";
import Home from "./pages/Home";
import ShipmentDetails from "./pages/ShipmentDetails";
import Login from "./pages/Login";

const Private = ({ children }: { children: ReactNode }) => (token.get() ? children : <Navigate to="/login" replace />);

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/chat/:token" element={<CustomerChat />} />
      <Route path="/ops/shipments/:awb" element={<Private><ShipmentDetails /></Private>} />
      <Route path="/login" element={<Login />} />
      <Route path="/ops" element={<Private><Dashboard /></Private>} />
      <Route path="/ops/conversations/:id" element={<Private><ConversationDetails /></Private>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
