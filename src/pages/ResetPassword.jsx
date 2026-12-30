import React, { useState, useRef } from "react";
import { createAuthActionGate, authAvailabilityMessage } from "@/lib/authFormActions";
import { Link, useSearchParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import PasswordInput from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import { Lock, AlertTriangle } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const resetToken = searchParams.get("token");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const actionGate = useRef(null);
  if (!actionGate.current) actionGate.current = createAuthActionGate();
  const [expired,setExpired]=useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if(loading||actionGate.current.busy)return;
    setError("");
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    const end=actionGate.current.begin(); if(!end)return;
    setLoading(true);
    try {
      await base44.auth.resetPassword({ resetToken, newPassword });
      try{sessionStorage.removeItem("public:reset-email");}catch{}
      window.location.href = "/login";
    } catch (err) {
      const status=err.status??err.response?.status;
      const invalid=[400,401,404,410,422].includes(status)&&!/password.*(?:weak|short|length|character)/i.test(err.message||"");
      setExpired(invalid);
      setError(invalid?"This reset link has expired or has already been used. Request a new link and open the newest email.":/password.*(?:weak|short|length|character)/i.test(err.message||"")?"Choose a stronger password and try again.":authAvailabilityMessage(err,"Your password could not reset. Check your connection and try again."));
    } finally {
      end(); setLoading(false);
    }
  };

  if (!resetToken) {
    return (
      <AuthLayout
        icon={AlertTriangle}
        title="Invalid reset link"
        subtitle="This password reset link is missing or invalid"
        footer={
          <Link to="/forgot-password" className="text-primary font-medium hover:underline">
            Request a new link
          </Link>
        }
      >
        <p className="text-sm text-foreground text-center">
          The link you used appears to be incomplete. Please request a new password reset email.
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={Lock}
      title="New password"
      subtitle="Enter your new password below"
    >
      {error && (
        <div role="alert" className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}{expired&&<Link to="/forgot-password" className="block mt-3 underline font-semibold">Request a new reset link</Link>}
        </div>
      )}
      <form onSubmit={handleSubmit} aria-busy={loading} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="password">New Password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <PasswordInput
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Confirm Password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <PasswordInput
              id="confirm"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
          {loading ? (
            <>
              Resetting...
            </>
          ) : (
            "Reset password"
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
