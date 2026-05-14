import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { authClient } from "@/lib/auth-client";
import { Button, Input, RadioGroup, Select, SelectItem } from "@heroui/react";
import { Card } from "@/components/Card";
import { Building2, ChevronLeft, CheckSquare } from "lucide-react";
import { OnboardingRadio } from "./_protected/-components/onboardRadio";
import { primaryUseCaseOptions, industryOptions, timezones } from "@/lib/constants";

interface OnboardingData {
  name: string;
  organization_name: string;
  primary_use_case: string;
  timezone: string;
  industry: string;
}

export const Route = createFileRoute("/onboarding")({
  component: OnboardingPage,
});

function OnboardingPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [onboardingData, setOnboardingData] = useState<OnboardingData>({
    name: "",
    organization_name: "",
    primary_use_case: "",
    timezone: "",
    industry: "",
  });
  const [currentStep, setCurrentStep] = useState(0);

  const totalSteps = 3;
  const progress = ((currentStep + 1) / totalSteps) * 100;

  useEffect(() => {
    const checkSession = async () => {
      const session = await authClient.getSession();
      if (!session.data?.user) {
        navigate({ to: "/login" });
      }
    };
    checkSession();
  }, [navigate]);

  const steps = [
    {
      title: "About You & Your Organization",
      icon: Building2,
      description: "Tell us about yourself and your organization",
      content: (
        <div className="space-y-4">
          <Input
            placeholder="Your name"
            value={onboardingData.name}
            onChange={(e) =>
              setOnboardingData({ ...onboardingData, name: e.target.value })
            }
            variant="bordered"
            size="lg"
            className="w-full"
          />
          <Input
            placeholder="Organization name"
            value={onboardingData.organization_name}
            onChange={(e) =>
              setOnboardingData({ ...onboardingData, organization_name: e.target.value })
            }
            variant="bordered"
            size="lg"
            className="w-full"
            description="This will appear in your dashboard and reports"
          />
        </div>
      ),
    },
    {
      title: "Primary Use Case",
      icon: Building2,
      description: "What will you primarily use Vera for?",
      content: (
        <div className="flex flex-col gap-1 w-full">
          <RadioGroup
            classNames={{ base: "w-full", }}
            onChange={(e) =>
              setOnboardingData({ ...onboardingData, primary_use_case: e.target.value })
            }
          >
            {primaryUseCaseOptions.map((usecase) => (
              <OnboardingRadio
                key={usecase.key}
                description={usecase.description}
                title={usecase.label}
                value={usecase.key}
              />
            ))}
          </RadioGroup>
        </div>
      ),
    },
    {
      title: "Regional Settings",
      icon: Building2,
      description: "Configure timezone and industry",
      content: (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Timezone</label>
            <Select
              placeholder="Select your timezone"
              selectedKeys={onboardingData.timezone ? [onboardingData.timezone] : []}
              onChange={(e) =>
                setOnboardingData({ ...onboardingData, timezone: e.target.value })
              }
              className="w-full"
              variant="bordered"
              size="lg"
            >
              {timezones.map((option) => (
                <SelectItem key={option.key}>{option.label}</SelectItem>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Industry</label>
            <Select
              placeholder="Select your industry"
              selectedKeys={onboardingData.industry ? [onboardingData.industry] : []}
              onChange={(e) =>
                setOnboardingData({ ...onboardingData, industry: e.target.value })
              }
              className="w-full"
              variant="bordered"
              size="lg"
            >
              {industryOptions.map((option) => (
                <SelectItem key={option.key}>{option.label}</SelectItem>
              ))}
            </Select>
          </div>
        </div>
      ),
    },
  ];

  const saveOnboarding = async (data: OnboardingData) => {
    const response = await fetch("/api/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return response.json();
  };

  const nextStep = async () => {
    if (currentStep < totalSteps - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      setLoading(true);
      try {
        await saveOnboarding(onboardingData);
        navigate({ to: "/dashboard" });
      } catch {
        setError("Failed to save onboarding");
      } finally {
        setLoading(false);
      }
    }
  };

  const canProceed = () => {
    if (currentStep === 0) return !!onboardingData.name?.trim() && !!onboardingData.organization_name?.trim();
    if (currentStep === 1) return !!onboardingData.primary_use_case;
    if (currentStep === 2) return !!onboardingData.timezone && !!onboardingData.industry;
    return false;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-8 space-y-6 rounded-2xl shadow-lg">
        <div className="text-center">
          <h1 className="text-2xl font-semibold text-gray-900">
            Welcome to Vera Intelligence
          </h1>
          <p className="mt-2 text-gray-600">
            Let's set up your account
          </p>
        </div>

        <div className="space-y-6">
          <div className="space-y-2">
            <div className="flex justify-between text-sm text-gray-600">
              <span>Step {currentStep + 1} of {totalSteps}</span>
              <span>{Math.round(progress)}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-indigo-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="space-y-4">
            {(() => {
              const step = steps[currentStep];
              const Icon = step.icon;
              return (
                <>
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-indigo-100 rounded-lg">
                      <Icon className="h-5 w-5 text-indigo-600" />
                    </div>
                    <h3 className="text-lg font-medium text-gray-900">
                      {step.title}
                    </h3>
                  </div>
                  <p className="text-sm text-gray-600">{step.description}</p>
                  {step.content}
                </>
              );
            })()}
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          <div className="flex gap-3">
            <Button
              type="button"
              variant="light"
              className="flex-1"
              startContent={<ChevronLeft className="h-4 w-4" />}
              onPress={() => currentStep === 0 ? navigate({ to: "/login" }) : setCurrentStep(currentStep - 1)}
            >
              {currentStep === 0 ? "Cancel" : "Back"}
            </Button>
            <Button
              type="button"
              className="flex-1"
              color="secondary"
              isDisabled={!canProceed()}
              isLoading={loading}
              endContent={
                currentStep < totalSteps - 1 ? null : <CheckSquare className="h-4 w-4" />
              }
              onPress={nextStep}
            >
              {currentStep < totalSteps - 1 ? "Continue" : "Complete"}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
