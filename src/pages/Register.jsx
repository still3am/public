import React, { useState, useEffect, useRef } from "react";
import { createAuthActionGate, authAvailabilityMessage } from "@/lib/authFormActions";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PasswordInput from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import { UserPlus, Mail, Lock } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";
import AppleIcon from "@/components/AppleIcon";
import FacebookIcon from "@/components/FacebookIcon";
import MicrosoftIcon from "@/components/MicrosoftIcon";
import { toast } from "@/components/ui/use-toast";
import { safeReturnTo } from "@/lib/authReturnTo";

export default function Register() {
  const providers=["apple","google","facebook","microsoft"];

  const [accepted,setAccepted]=useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const actionGate = useRef(null);
  if (!actionGate.current) actionGate.current = createAuthActionGate();
  const [showOtp, setShowOtp] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [resending,setResending]=useState(false),[resendWait,setResendWait]=useState(0);
  useEffect(()=>{if(!resendWait)return;const timer=setTimeout(()=>setResendWait(value=>Math.max(0,value-1)),1000);return()=>clearTimeout(timer);},[resendWait]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if(loading||actionGate.current.busy)return;
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if(!accepted){setError('Accept the terms and confirm you are at least 13 to continue.');return;}
    const end = actionGate.current.begin(); if (!end) return;
    setLoading(true);
    try {
      await base44.auth.register({ email:email.trim(), password });
      setEmail(email.trim());setResendWait(30);setShowOtp(true);
    } catch (err) {
      setError(err.message || "Registration failed");
    } finally {
      end(); setLoading(false);
    }
  };

  const handleVerify = async () => {
    if(loading||resending||!/^\d{6}$/.test(otpCode))return;
    const end = actionGate.current.begin(); if (!end) return;
    setError("");
    setLoading(true);
    try {
      const result = await base44.auth.verifyOtp({ email, otpCode });
      // Handle both possible return shapes: { access_token: "..." } or the token string directly
      const token = result?.access_token || (typeof result === "string" ? result : null);
      if (token) {
        base44.auth.setToken(token);
      }
      if(!token) await base44.auth.loginViaEmailPassword(email,password);
      window.location.href = safeReturnTo();
    } catch (err) {
      setError(err.message || "Invalid verification code");
    } finally {
      end(); setLoading(false);
    }
  };

  const handleResend = async () => {
    if(resending||loading||resendWait)return;
    const end = actionGate.current.begin(); if (!end) return;
    setResending(true);setError("");
    try {
      await base44.auth.resendOtp(email);setResendWait(30);
      toast({
        title: "Code sent",
        description: "Check your email for the new code.",
      });
    } catch (err) {
      setError(err.message || "Failed to resend code");
    }finally{end();setResending(false);}
  };


  const handleProvider = async (provider) => {
    if(!accepted){setError("Accept the terms and confirm you are at least 13 to continue.");return;}
    const end = actionGate.current.begin();
    if (!end) return;
    setError(""); setLoading(true);
    try {
      await base44.auth.loginWithProvider(provider, safeReturnTo());
    } catch (err) {
      setError(authAvailabilityMessage(err, "Could not open sign-in. Please try again."));
    } finally { end(); setLoading(false); }
  };


  if (showOtp) {
    return (
      <AuthLayout
      brandMotion
        icon={Mail}
        title="Verify your email"
        subtitle={`We sent a code to ${email}`}
      >
        {error && (
          <div role="alert" className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        )}
        <div className="flex justify-center mb-6">
          <InputOTP
            aria-label="Email verification code" inputMode="numeric" onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();handleVerify();}}}
            maxLength={6}
            value={otpCode}
            onChange={code=>setOtpCode(code.replace(/\D/g,"").slice(0,6))}
            autoFocus
            autoComplete="one-time-code"
          >
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        <Button
          className="w-full h-12 font-medium"
          onClick={handleVerify}
          disabled={loading || resending || !/^\d{6}$/.test(otpCode)}
        >
          {loading ? (
            <>
              Verifying...
            </>
          ) : (
            "Verify"
          )}
        </Button>
        <p className="text-center text-sm text-muted-foreground mt-4">
          Didn't receive the code?{" "}
          <button disabled={resending||loading||resendWait>0} onClick={handleResend} className="text-primary font-medium hover:underline disabled:opacity-50 min-h-11 px-2">
            {resending?"Sending…":resendWait?`Resend in ${resendWait}s`:"Resend"}
          </button>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      brandMotion
      icon={UserPlus}
      title="Create your account"
      subtitle="Sign up to get started"
      footer={
        <>
          Already have an account?{" "}
          <Link to={`/login?returnTo=${encodeURIComponent(safeReturnTo())}`} className="text-primary font-medium hover:underline">
            Log in
          </Link>
        </>
      }
    >
      {error && (
        <div role="alert" className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}
        </div>
      )}

      <div className="auth-consent mb-5 flex items-start gap-3 text-sm"><input id="register-consent" type="checkbox" checked={accepted} disabled={loading} onChange={e=>setAccepted(e.target.checked)} aria-describedby="register-policy" className="mt-1 h-5 w-5 shrink-0 accent-current"/><div><label htmlFor="register-consent" className="block min-h-6 cursor-pointer">I am at least 13 and accept the terms and community standards.</label><p id="register-policy" className="text-xs text-muted-foreground mt-1">Read the <Link className="underline" to="/terms">terms and community standards</Link> and <Link className="underline" to="/privacy">privacy policy</Link>.</p></div></div>
      <div className="space-y-3 mb-6">
        {providers.includes('apple')&&(
        <Button
          variant="outline"
          className="w-full h-12 text-sm font-medium"
          disabled={loading} onClick={()=>handleProvider("apple")}
        >
          <AppleIcon className="w-5 h-5 mr-2" />
          Continue with Apple
        </Button>
        )}
        {providers.includes('google')&&(
        <Button
          variant="outline"
          className="w-full h-12 text-sm font-medium"
          disabled={loading} onClick={()=>handleProvider("google")}
        >
          <GoogleIcon className="w-5 h-5 mr-2" />
          Continue with Google
        </Button>
        )}
        {providers.includes('facebook')&&(
        <Button
          variant="outline"
          className="w-full h-12 text-sm font-medium"
          disabled={loading} onClick={()=>handleProvider("facebook")}
        >
          <FacebookIcon className="w-5 h-5 mr-2" />
          Continue with Facebook
        </Button>
        )}
        {providers.includes('microsoft')&&(
        <Button
          variant="outline"
          className="w-full h-12 text-sm font-medium"
          disabled={loading} onClick={()=>handleProvider("microsoft")}
        >
          <MicrosoftIcon className="w-5 h-5 mr-2" />
          Continue with Microsoft
        </Button>
        )}
      </div>

      <div className="relative mb-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-3 text-muted-foreground">or</span>
        </div>
      </div>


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
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <PasswordInput
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
              Creating account...
            </>
          ) : (
            "Create account"
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}