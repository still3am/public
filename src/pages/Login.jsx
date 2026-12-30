import { safeReturnTo } from "@/lib/authReturnTo";
import React, { useState, useRef } from "react";
import { createAuthActionGate, authAvailabilityMessage } from "@/lib/authFormActions";
import { Link, useSearchParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PasswordInput from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import { LogIn, Mail, Lock } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";
import AppleIcon from "@/components/AppleIcon";
import FacebookIcon from "@/components/FacebookIcon";
import MicrosoftIcon from "@/components/MicrosoftIcon";

export default function Login() {
  const [searchParams] = useSearchParams();
  const switchingAccount = searchParams.get("switchAccount") === "1";
  const providers = ["apple", "google", "facebook", "microsoft"];

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const actionGate = useRef(null);
  if (!actionGate.current) actionGate.current = createAuthActionGate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    const end = actionGate.current.begin();
    if (!end) return;
    setError("");
    setLoading(true);
    try {
      await base44.auth.loginViaEmailPassword(email.trim(), password);
      window.location.href = safeReturnTo();
    } catch (err) {
      setError(authAvailabilityMessage(err, "Could not sign in. Check your email and password, or reset your password."));
    } finally {
      end(); setLoading(false);
    }
  };


  const handleProvider = async (provider) => {
    const end = actionGate.current.begin();
    if (!end) return;
    setError(""); setLoading(true);
    try {
      await base44.auth.loginWithProvider(provider, safeReturnTo());
    } catch (err) {
      setError(authAvailabilityMessage(err, "Could not open sign-in. Please try again."));
    } finally { end(); setLoading(false); }
  };


  return (
    <AuthLayout
      brandMotion
      icon={LogIn}
      title={switchingAccount ? "Add existing account" : "Welcome back"}
      subtitle={switchingAccount ? "Sign in to your other account" : "Log in to your account"}
      footer={
      <>
          {switchingAccount ? <Link to="/profile" className="text-primary font-medium hover:underline">Back to your current account</Link> : <>
          Don't have an account?{" "}
          <Link to={`/register?returnTo=${encodeURIComponent(safeReturnTo())}`} className="text-primary font-medium hover:underline">
            Create one
          </Link></>}
        </>
      }>
      
      

      
      <div className="space-y-3 mb-6">
        {providers.includes('apple') &&
        <Button
          variant="outline"
          className="w-full h-12 text-sm font-medium"
          disabled={loading} onClick={()=>handleProvider("apple")}>
          
          <AppleIcon className="w-5 h-5 mr-2" />
          Continue with Apple
        </Button>
        }
        {providers.includes('google') &&
        <Button
          variant="outline"
          className="w-full h-12 text-sm font-medium"
          disabled={loading} onClick={()=>handleProvider("google")}>
          
          <GoogleIcon className="w-5 h-5 mr-2" />
          Continue with Google
        </Button>
        }
        {providers.includes('facebook') &&
        <Button
          variant="outline"
          className="w-full h-12 text-sm font-medium"
          disabled={loading} onClick={()=>handleProvider("facebook")}>
          
          <FacebookIcon className="w-5 h-5 mr-2" />
          Continue with Facebook
        </Button>
        }
        {providers.includes('microsoft') &&
        <Button
          variant="outline"
          className="w-full h-12 text-sm font-medium"
          disabled={loading} onClick={()=>handleProvider("microsoft")}>
          
          <MicrosoftIcon className="w-5 h-5 mr-2" />
          Continue with Microsoft
        </Button>
        }
      </div>

      <div className="relative mb-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-3 text-muted-foreground">or</span>
        </div>
      </div>

      {error &&
      <div role="alert" className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}
        </div>
      }

      <nav aria-label="Privacy and support" className="flex flex-wrap items-center justify-center gap-1.5 text-center text-xs text-muted-foreground mb-4 w-full"><Link to="/privacy" className="underline underline-offset-2">Privacy</Link><span aria-hidden="true">·</span><Link to="/terms" className="underline underline-offset-2">Terms</Link><span aria-hidden="true">·</span><Link to="/support" className="underline underline-offset-2">Support</Link></nav>
      <form onSubmit={handleSubmit} aria-busy={loading} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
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
              required />
            
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link to={`/forgot-password?returnTo=${encodeURIComponent(safeReturnTo())}`} className="text-xs text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <PasswordInput
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10 h-12"
              required />
            
          </div>
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
          {loading ?
          <>
              Logging in...
            </> :

          "Log in"
          }
        </Button>
      </form>
    </AuthLayout>);

}