type Envs =
  | "VITE_MIXPANEL_SECRET"
  | "AWS_S3_SOP_BUCKET"
  | "AWS_S3_RECORDING_BUCKET"
  | "AWS_REGION";
export function getEnv(key: Envs) {
    const value = process.env[key]||import.meta.env[key];
    if (!value) {
        console.error(`Environment variable ${key} is not defined`);
        return null
    }
    return value;
}