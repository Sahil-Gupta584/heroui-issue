import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import {
  Button, Divider, Input
} from "@heroui/react";
import { Card } from "@/components/Card";
import { Mail } from "lucide-react";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [{ title: "Login | Vera Intelligence" }],
  }),
  component: LoginPage,
});

function LoginPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<"login" | "success">("login");

  const handleLogin = async () => {
    setError("");
    setLoading(true);

    try {
      if (!email) {
        setError("Please enter your email address");
        setLoading(false);
        return;
      }

      const result = await authClient.signIn.magicLink({ email });

      if (result.error) {
        setError(result.error.message || "Failed to send magic link");
        // @ts-expect-error 
      } else if (result.data?.user?.id) {
        // Bypass email - session created immediately
        // Force a full page reload to ensure cookies are picked up
        window.location.href = '/dashboard';
      } else {
        // Normal flow - magic link sent
        setView("success");
      }
    } catch (err) {
      console.error(err);
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  if (view === "success") {
    return (
      <div className="h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100">
        <Card className="w-full max-w-md p-8 space-y-6 rounded-2xl shadow-lg">
          <div className="text-center">
            <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
              <Mail className="w-8 h-8 text-green-600" />
            </div>
            <h1 className="text-2xl font-semibold text-gray-900">
              Check your email
            </h1>
            <p className="mt-3 text-gray-600">
              We sent a magic link to <strong>{email}</strong>
            </p>
            <p className="mt-2 text-sm text-gray-500">
              Click the link in the email to sign in.
            </p>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col max-w-md items-center justify-center m-auto">
      <Card className="w-full max-w-md p-8 space-y-6 rounded-2xl shadow-lg">
        <div className="text-center">
          <div className="flex gap-4 items-center justify-center">
            <img src="/favicon.png" alt="logo" className="h-10 w-10" />
            <h1 className="text-2xl font-bold text-gray-900">
              Vera Intelligence
            </h1>
          </div>
          <p className="mt-3 text-gray-600">
            Sign in to your account with a magic link
          </p>
        </div>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            handleLogin();
          }}
        >
          <div className="space-y-2">
            <label
              htmlFor="email"
              className="text-sm font-medium text-gray-700"
            >
              Email address
            </label>
            <Input
              autoFocus={true}
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              variant="bordered"
              placeholder="you@example.com"
              size="lg"
              className="w-full"
              disabled={loading}
            />
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          <Button
            type="submit"
            isLoading={loading}
            className="w-full"
            color="secondary"
            size="lg"
            startContent={<Mail className="h-4 w-4" />}
          >
            {loading ? "Sending..." : "Send Magic Link"}
          </Button>
          <Divider className="my-4" />
          <p className="text-default-500 text-sm text-center">
            No password required. We'll email you a secure link to sign in.
          </p>
        </form>
      </Card>
    </div>
  );
}
