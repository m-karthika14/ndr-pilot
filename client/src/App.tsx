/**
 * @file Routes. Operations pages require a token; the server checks it again.
 *
 * Connected to: rendered by `main.tsx`; mounts the pages.
 */
import { Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { token } from "./api";
import Layout from "./components/Layout";
import Attention from "./pages/Attention";
import Brands from "./pages/Brands";
import ConversationDetails from "./pages/ConversationDetails";
import Conversations from "./pages/Conversations";
import CustomerChat from "./pages/CustomerChat";
import Dashboard from "./pages/Dashboard";
import Deliveries from "./pages/Deliveries";
import Home from "./pages/Home";
import ShipmentDetails from "./pages/ShipmentDetails";
import Login from "./pages/Login";
import RescueLab from "./pages/RescueLab";

const Private = ({ children }: { children: ReactNode }) => (token.get() ? children : <Navigate to="/login" replace />);

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/chat/:token" element={<CustomerChat />} />
      <Route path="/login" element={<Login />} />
      <Route path="/ops" element={<Private><Layout /></Private>}>
        <Route index element={<Dashboard />} />
        <Route path="conversations" element={<Conversations />} />
        <Route path="conversations/:id" element={<ConversationDetails />} />
        <Route path="attention" element={<Attention />} />
        <Route path="brands" element={<Brands />} />
        <Route path="lab" element={<RescueLab />} />
        <Route path="deliveries" element={<Deliveries />} />
        <Route path="shipments/:awb" element={<ShipmentDetails />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
