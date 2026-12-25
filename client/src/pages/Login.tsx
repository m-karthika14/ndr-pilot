/**
 * @file Operator login.
 *
 * Connected to: route `/login` in `App`; uses `api`.
 */
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, token } from "../api";
import BackButton from "../components/BackButton";

export default function Login() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      token.set((await api<{ token: string }>("/login", { password })).token);
      navigate("/ops");
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-24 max-w-sm space-y-3 rounded-lg border border-slate-200 bg-white p-6">
      <BackButton className="-ml-2 text-slate-500 hover:bg-slate-100" />
      <h1 className="text-lg font-semibold">NDR Pilot operations</h1>
      <label className="block text-sm">
        Password
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus
          className="mt-1 w-full rounded border border-slate-300 p-2" />
      </label>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <button className="w-full rounded bg-indigo-600 p-2 font-medium text-white">Log in</button>
    </form>
  );
}
