import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const AuthContext = createContext({});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (authUser) => {
    if (!authUser) {
      setProfile(null);
      return;
    }
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authUser.id)
        .maybeSingle();

      if (!error && data) {
        setProfile(data);
      } else {
        setProfile({
          id: authUser.id,
          email: authUser.email,
          full_name: authUser.user_metadata?.full_name || authUser.email?.split("@")[0] || "User",
          role: "admin",
        });
      }
    } catch {
      setProfile({
        id: authUser.id,
        email: authUser.email,
        full_name: authUser.email?.split("@")[0] || "User",
        role: "admin",
      });
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const activeUser = session?.user ?? null;
      setUser(activeUser);
      loadProfile(activeUser);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setRecoveryMode(true);
      } else if (event === "SIGNED_OUT") {
        setRecoveryMode(false);
      }
      const activeUser = session?.user ?? null;
      setUser(activeUser);
      loadProfile(activeUser);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email, password) => {
    return await supabase.auth.signInWithPassword({ email, password });
  };

  const resetPassword = async (email) => {
    return await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    });
  };

  const updatePassword = async (newPassword) => {
    const res = await supabase.auth.updateUser({ password: newPassword });
    if (!res.error) {
      setRecoveryMode(false);
    }
    return res;
  };

  const updateProfile = async ({ full_name }) => {
    if (!user) return { error: { message: "Not authenticated" } };
    const cleanName = String(full_name || "").trim();
    if (!cleanName) return { error: { message: "Name cannot be empty" } };

    await supabase.auth.updateUser({ data: { full_name: cleanName } });
    const { data, error } = await supabase
      .from("profiles")
      .update({ full_name: cleanName })
      .eq("id", user.id)
      .select()
      .maybeSingle();

    if (!error && data) {
      setProfile(data);
    } else {
      setProfile((prev) => (prev ? { ...prev, full_name: cleanName } : prev));
    }
    return { data, error };
  };

  const signOut = async () => {
    return await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        recoveryMode,
        clearRecoveryMode: () => setRecoveryMode(false),
        signIn,
        signOut,
        resetPassword,
        updatePassword,
        updateProfile,
        loading,
      }}
    >
      {!loading && children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
