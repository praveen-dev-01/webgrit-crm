import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { Lock, Mail, ArrowRight, Loader2, CheckCircle2, KeyRound } from "lucide-react";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mode, setMode] = useState("signin"); // 'signin' | 'forgot'
  const [error, setError] = useState(null);
  const [infoMessage, setInfoMessage] = useState(null);
  const [loading, setLoading] = useState(false);
  const { signIn, resetPassword, updatePassword, recoveryMode, clearRecoveryMode } = useAuth();
  const navigate = useNavigate();

  const activeMode = recoveryMode ? "recovery" : mode;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (activeMode === "recovery") {
      if (newPassword.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      setLoading(true);
      const { error: updateErr } = await updatePassword(newPassword);
      setLoading(false);
      if (updateErr) {
        setError(updateErr.message);
      } else {
        setInfoMessage("Password updated successfully! Redirecting...");
        setTimeout(() => navigate("/dashboard"), 800);
      }
      return;
    }

    setLoading(true);
    if (activeMode === "forgot") {
      const { error: resetErr } = await resetPassword(email);
      setLoading(false);
      if (resetErr) {
        setError(resetErr.message);
      } else {
        setInfoMessage("Password reset link sent! Check your email inbox.");
      }
      return;
    }

    const { error: signInErr } = await signIn(email, password);
    if (signInErr) {
      setError(signInErr.message);
      setLoading(false);
    } else {
      navigate("/dashboard");
    }
  };

  return (
    <div className="min-h-screen bg-[#0a1628] flex items-center justify-center p-4">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#026cfe]/20 rounded-full blur-[100px] mix-blend-screen opacity-50"></div>
      </div>

      <div className="w-full max-w-md bg-white/5 backdrop-blur-2xl border border-white/10 rounded-3xl p-8 relative z-10 shadow-2xl">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-white tracking-tight flex justify-center items-center gap-2 mb-2">
            <span className="bg-[#026cfe] text-white rounded px-2 py-0.5 text-2xl font-black">CRM</span>
            Webgrit
          </h1>
          <p className="text-gray-400">
            {activeMode === "signin"
              ? "Sign in to manage your pipeline."
              : activeMode === "forgot"
              ? "Reset your account password."
              : "Choose a new password for your account."}
          </p>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-3 rounded-xl text-sm mb-6 text-center">
            {error}
          </div>
        )}

        {infoMessage && (
          <div className="bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 p-3 rounded-xl text-sm mb-6 flex items-center justify-center gap-2">
            <CheckCircle2 size={16} />
            <span>{infoMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {activeMode !== "recovery" && (
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@webgrit.com"
                  className="w-full bg-white/5 border border-white/10 text-white rounded-xl pl-10 pr-4 py-3 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#026cfe] transition-all"
                />
              </div>
            </div>
          )}

          {activeMode === "signin" && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-gray-300">Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setError(null);
                    setInfoMessage(null);
                  }}
                  className="text-xs text-blue-400 hover:text-blue-300 font-medium"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  className="w-full bg-white/5 border border-white/10 text-white rounded-xl pl-10 pr-4 py-3 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#026cfe] transition-all"
                />
              </div>
            </div>
          )}

          {activeMode === "recovery" && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">New Password</label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="At least 6 characters"
                    className="w-full bg-white/5 border border-white/10 text-white rounded-xl pl-10 pr-4 py-3 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#026cfe] transition-all"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Repeat new password"
                    className="w-full bg-white/5 border border-white/10 text-white rounded-xl pl-10 pr-4 py-3 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#026cfe] transition-all"
                  />
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#026cfe] hover:bg-[#0256cc] text-white font-bold py-3 px-4 rounded-xl transition-all shadow-lg hover:shadow-[#026cfe]/30 flex items-center justify-center gap-2 mt-4 disabled:opacity-70"
          >
            {loading ? (
              <Loader2 className="animate-spin" size={20} />
            ) : (
              <>
                {activeMode === "signin"
                  ? "Sign In to Pipeline"
                  : activeMode === "forgot"
                  ? "Send Reset Link"
                  : "Update Password"}
                <ArrowRight size={20} />
              </>
            )}
          </button>

          {activeMode !== "signin" && (
            <button
              type="button"
              onClick={() => {
                clearRecoveryMode();
                setMode("signin");
                setError(null);
                setInfoMessage(null);
              }}
              className="w-full text-center text-sm text-gray-400 hover:text-white transition-colors pt-1"
            >
              Back to Sign In
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
