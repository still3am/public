import {safeReturnTo} from "@/lib/authReturnTo";
import React, { useState, useRef } from "react";
import { createAuthActionGate, authAvailabilityMessage } from "@/lib/authFormActions";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, ArrowLeft } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";

export default function ForgotPassword() {
  const [email, setEmail] = useState(()=>{try{return sessionStorage.getItem("public:reset-email")||"";}catch{return "";}});
  const [loading, setLoading] = useState(false);
  const actionGate = useRef(null);
  if (!actionGate.current) actionGate.current = createAuthActionGate();
  const [sent, setSent] = useState(false);
  const [error,setError]=useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    const end = actionGate.current.begin(); if (!end) return;
    try{sessionStorage.setItem("public:reset-email",email.trim());}catch{}
    setLoading(true);setError("");
    try {
      await base44.auth.resetPasswordRequest(email.trim());setSent(true);
    } catch(e) {
      const status=e.status??e.response?.status;
      if(!status||status===402||status===429||status>=500)setError(authAvailabilityMessage(e,"The reset request could not send. Check your connection and try again."));else setSent(true);
    } finally {
      end(); setLoading(false);
    }
  };

  return (
    <AuthLayout
      icon={Mail}
      title="Reset password"
      subtitle="We'll send you a link to reset it"
      footer={
        <Link to={`/login?returnTo=${encodeURIComponent(safeReturnTo())}`} className="text-primary font-medium hover:underline">
          <ArrowLeft className="w-3 h-3 inline mr-1" />Back to log in
        </Link>
      }
    >
      {error&&<p role="alert" className="text-sm text-destructive mb-3">{error}</p>}
      {sent ? (
        <div className="text-sm text-foreground text-center" role="status">
          If an account exists with that email, you'll receive a password reset link shortly. Use the newest email; older links may expire.
          <button type="button" className="block mx-auto mt-4 underline min-h-11 px-2" onClick={()=>setSent(false)}>Check email or request another link</button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} aria-busy={loading} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email address</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
              <Input
                id="email"
                type="email" inputMode="email" autoCapitalize="none" spellCheck={false}
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-10 h-12"
                required
              />
            </div>
          </div>
          <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
            {loading ? (
              <>
                Sending...
              </>
            ) : (
              "Send reset link"
            )}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
