import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button, Card, CardBody, Input } from "@heroui/react";
import { Loader2, CheckCircle, XCircle, Mail, User } from "lucide-react";
import { getSession } from "@/lib/auth-server";
import { acceptInvite, getInviteDetails } from "./-actions";

export const Route = createFileRoute("/invite/")({
  head: () => ({meta: [{ title: "Invite | Vera Intelligence" }]}),
  loader: async () => {
    const session = await getSession();
    return {user:session?.user};
  },
  component: InvitePage,
});

type InviteStatus =
  | "loading"
  | "name-input"
  | "sending-magic"
  | "success"
  | "error"
  | "magic-sent";

function InvitePage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<InviteStatus>("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [name, setName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const { user } = Route.useLoaderData();

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const token = searchParams.get("token");

    if (!token) {
      setStatus("error");
      setErrorMessage("Invalid invitation link");
      return;
    }

    if (user?.id) {
      acceptInvite({ data: { token } })
        .then((data) => {
          if (data.error) {
            setStatus("error");
            setErrorMessage(data.error);
            return;
          }
          setStatus("success");
        })
        .catch((error) => {
          setStatus("error");
          setErrorMessage(error.message || "Failed to accept invitation");
        });
    }else{
      setStatus("name-input");
    }
  }, []);

  const handleSubmitName = async () => {
    if (!name.trim()) {
      setErrorMessage("Please enter your name");
      return;
    }

    setStatus("sending-magic");
    setErrorMessage("");

    const searchParams = new URLSearchParams(window.location.search);
    const token = searchParams.get("token");

    if (!token) {
      setStatus("error");
      setErrorMessage("Invalid invitation link");
      return;
    }

    try {
      const callbackUrl = `${window.location.origin}/invite?token=${token}`;
      const inviteData = await getInviteDetails({ data: { token } });
      if (inviteData.error) {
        setStatus("error");
        setErrorMessage(inviteData.error);
        return;
      }
      console.error(inviteData.inviteData);
      
      setInviteEmail(inviteData.inviteData.email);
      setStatus("sending-magic");
      const result = await authClient.signIn.magicLink({
        name,
        email: inviteData.inviteData.email,
        callbackURL: callbackUrl,
      });
      
      setStatus("magic-sent");
      if (result.error) {
        setStatus("error");
        setErrorMessage(result.error.message || "Failed to send magic link");
      } else {
        setStatus("magic-sent");
      }
    } catch (error) {
      console.error(error);
      
      setStatus("error");
      setErrorMessage("An unexpected error occurred");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardBody className="p-8">
          {status === "loading" && (
            <div className="text-center">
              <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-gray-900 mb-2">
                Accepting Invitation...
              </h2>
              <p className="text-gray-600">
                Please wait while we process your invitation.
              </p>
            </div>
          )}

          {status === "name-input" && (
            <div className="text-center">
              <User className="w-12 h-12 text-indigo-600 mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-gray-900 mb-2">
                Welcome!
              </h2>
              <p className="text-gray-600 mb-6">
                You&apos;ve been invited to join. Please enter your name to
                continue.
              </p>
              <div className="space-y-4">
                <Input
                  type="text"
                  label="Your Name"
                  placeholder="Enter your full name"
                  name="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSubmitName()}
                  variant="bordered"
                />
                {errorMessage && (
                  <p className="text-red-500 text-sm">{errorMessage}</p>
                )}
                <Button
                  color="primary"
                  className="w-full"
                  onPress={handleSubmitName}
                >
                  Continue
                </Button>
              </div>
            </div>
          )}

          {status === "sending-magic" && (
            <div className="text-center">
              <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-gray-900 mb-2">
                Sending Login Link...
              </h2>
              <p className="text-gray-600">
                We&apos;re sending a magic link to{" "}
                <strong>{inviteEmail}</strong>
              </p>
            </div>
          )}

          {status === "magic-sent" && (
            <div className="text-center">
              <Mail className="w-12 h-12 text-green-500 mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-gray-900 mb-2">
                Check Your Email
              </h2>
              <p className="text-gray-600 mb-4">
                We&apos;ve sent a magic link to <strong>{inviteEmail}</strong>.
              </p>
              <p className="text-gray-600 mb-6">
                Click the link in the email to sign in and accept the
                invitation.
              </p>
              <p className="text-sm text-gray-500">
                Didn&apos;t receive the email? Check your spam folder.
              </p>
            </div>
          )}

          {status === "success" && (
            <div className="text-center">
              <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-gray-900 mb-2">
                Invitation Accepted!
              </h2>
              <p className="text-gray-600 mb-6">
                You have successfully joined the team.
              </p>
              <Button
                color="primary"
                onPress={() => navigate({ to: "/dashboard" })}
                className="w-full"
              >
                Go to Dashboard
              </Button>
            </div>
          )}

          {status === "error" && (
            <div className="text-center">
              <XCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-gray-900 mb-2">
                Unable to Accept Invitation
              </h2>
              <p className="text-gray-600 mb-6">{errorMessage}</p>
              <Button
                variant="light"
                onPress={() => navigate({ to: "/login" })}
              >
                Back to Login
              </Button>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
