import mixpanel from "mixpanel-browser";
import { getEnv } from "./getEnv";

export const trackEvent = (eventName: string, properties?: Record<string, any>) => {
  if (!getEnv('VITE_MIXPANEL_SECRET')) return;
  
  // Filter out PII from event properties
  const sanitizedProperties = properties ? Object.entries(properties).reduce((acc, [key, value]) => {
    const piiFields = ['email', 'name', 'avatar', '$email', '$name', '$avatar', 'phone', 'address'];
    if (!piiFields.includes(key.toLowerCase())) {
      acc[key] = value;
    }
    return acc;
  }, {} as Record<string, any>) : undefined;
  
  mixpanel.track(eventName, sanitizedProperties);
};

export const identifyUser = (userId: string, properties?: Record<string, any>) => {
  if (!getEnv('VITE_MIXPANEL_SECRET')) return;
  
  mixpanel.identify(String(userId));

  if (properties && Object.keys(properties).length > 0) {
    // Filter out any PII before sending
    const sanitizedProperties = Object.entries(properties).reduce((acc, [key, value]) => {
      // Block PII fields
      const piiFields = ['email', 'name', 'avatar', '$email', '$name', '$avatar', 'phone', 'address'];
      if (!piiFields.includes(key.toLowerCase())) {
        acc[key] = value;
      }
      return acc;
    }, {} as Record<string, any>);
    
    mixpanel.people.set(sanitizedProperties);
  } else {
    mixpanel.people.set({
      'Last Seen': new Date().toISOString()
    });
  }
};
