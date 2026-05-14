import Mixpanel from 'mixpanel';
import { env } from './env';

// Initialize Mixpanel only if the secret is provided.
const mixpanelToken = env.VITE_MIXPANEL_SECRET;
const mixpanel = mixpanelToken ? Mixpanel.init(mixpanelToken) : null;

export const mixpanelServer = {
  /**
   * Extracts the Mixpanel Distinct ID from request cookies. 
   * Mixpanel stores its ID in a cookie named `mp_<TOKEN>_mixpanel`.
   */
  getDistinctId: (request: Request, dbUserId?: string): string => {
    if (!mixpanelToken) return dbUserId || 'anonymous';

    try {
      const cookieHeader = request.headers.get('cookie') || '';
      // Cookie name is based on the public Project Token
      const cookieName = `mp_${mixpanelToken}_mixpanel`;

      const cookies = Object.fromEntries(
        cookieHeader.split('; ').map(c => {
          const [key, ...val] = c.split('=');
          return [key, val.join('=')];
        })
      );

      const mpCookie = cookies[cookieName];
      if (mpCookie) {
        const decoded = JSON.parse(decodeURIComponent(mpCookie));
        if (decoded.distinct_id) return decoded.distinct_id;
      }
    } catch (e) {
      // Fallback
    }

    return dbUserId || 'anonymous';
  },

  track: (eventName: string, distinctId: string | number, properties: Record<string, any> = {}) => {
    if (!mixpanel) return;

    // Filter out PII from properties
    const sanitizedProperties = Object.entries(properties).reduce((acc, [key, value]) => {
      const piiFields = ['email', 'name', 'avatar', '$email', '$name', '$avatar', 'phone', 'address'];
      if (!piiFields.includes(key.toLowerCase())) {
        acc[key] = value;
      }
      return acc;
    }, {} as Record<string, any>);

    mixpanel.track(eventName, {
      ...sanitizedProperties,
      distinct_id: String(distinctId),
      "$ip": 0, // Explicitly disable IP tracking
    });
  },

  alias: (userId: string | number, anonymousId: string) => {
    const userIdStr = String(userId);
    if (!mixpanel || !userIdStr || !anonymousId || userIdStr === anonymousId) return;
    mixpanel.alias(String(userId), anonymousId);
  },

  identify: (userId: string | number, properties: Record<string, any> = {}, anonymousId?: string) => {
    if (!mixpanel) return;

    // Filter out PII from properties
    const sanitizedProperties = Object.entries(properties).reduce((acc, [key, value]) => {
      const piiFields = ['email', 'name', 'avatar', '$email', '$name', '$avatar', 'phone', 'address'];
      if (!piiFields.includes(key.toLowerCase())) {
        acc[key] = value;
      }
      return acc;
    }, {} as Record<string, any>);

    mixpanel.people.set(String(userId), {
      ...sanitizedProperties,
      $set_once: {
        'First Identified': new Date().toISOString(),
      },
      $ip: 0, // Explicitly disable IP tracking
    });

    if (anonymousId) {
      mixpanelServer.alias(userId, anonymousId);
    }
  },

  people: {
    set: (userId: string | number, properties: Record<string, any>) => {
      if (!mixpanel) return;
      
      // Filter out PII from properties
      const sanitizedProperties = Object.entries(properties).reduce((acc, [key, value]) => {
        const piiFields = ['email', 'name', 'avatar', '$email', '$name', '$avatar', 'phone', 'address'];
        if (!piiFields.includes(key.toLowerCase())) {
          acc[key] = value;
        }
        return acc;
      }, {} as Record<string, any>);
      
      mixpanel.people.set(String(userId), {
        ...sanitizedProperties,
        $ip: 0, // Explicitly disable IP tracking
      });
    }
  }
};
