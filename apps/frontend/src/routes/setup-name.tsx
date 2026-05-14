import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { authClient } from "@/lib/auth-client";
import { Button, Input } from "@heroui/react";
import { Card } from "@/components/Card";

export const Route = createFileRoute("/setup-name")({
  component: SetupNamePage,
});

function SetupNamePage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    authClient.getSession().then((session) => {
      if (!session.data?.user) {
        navigate({ to: "/login" });
      } else if (session.data.user.name?.trim()) {
        navigate({ to: "/dashboard" });
      }
    });
  }, [navigate]);

  const handleSubmit = async () => {
    if (!name.trim()) return;
    setLoading(true);
    setError("");
    try {
      const result = await authClient.updateUser({ name: name.trim() });
      if (result.error) {
        setError(result.error.message || "Failed to save name");
      } else {
        navigate({ to: "/dashboard" });
      }
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100">
      <Card className="w-full max-w-md p-8 space-y-6 rounded-2xl shadow-lg">
        <div className="text-center">
          <h1 className="text-2xl font-semibold text-gray-900">
            What's your name?
          </h1>
          <p className="mt-2 text-gray-600">
            This is how you'll appear to your team.
          </p>
        </div>

        <div className="space-y-4">
          <Input
            placeholder="Your full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            variant="bordered"
            size="lg"
            className="w-full"
            autoFocus
          />

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          <Button
            type="button"
            className="w-full"
            color="secondary"
            size="lg"
            isDisabled={!name.trim()}
            isLoading={loading}
            onPress={handleSubmit}
          >
            Continue
          </Button>
        </div>
      </Card>
    </div>
  );
}
