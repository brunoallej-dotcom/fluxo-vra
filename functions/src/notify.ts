export interface LeadOwner {
  personId: string;
  name: string;
}

export interface AlertConfig {
  allMaxPerDay: number;
  maxPerHour: number;
  recipients: ReadonlyMap<string, string>;
}

export type NotifyMode = 'all' | 'owner';
export type NotifyStatus = 'sent' | 'partial' | 'failed' | 'capped' | 'not_qualified' | 'no_recipients';

export interface NotifyResult {
  status: NotifyStatus;
  mode: NotifyMode | null;
  recipients: number;
  okCount: number;
  errorCodes: string[];
}

export interface NotificationPlan {
  initial: NotifyResult;
  phones: string[];
}

export function planNotification(
  qualified: boolean,
  owner: LeadOwner | null,
  activeOwners: readonly LeadOwner[],
  dailyQualified: number,
  hourlyAlerts: number,
  config: AlertConfig,
): NotificationPlan {
  const skipped = (status: NotifyStatus, mode: NotifyMode | null = null): NotificationPlan => ({
    initial: { status, mode, recipients: 0, okCount: 0, errorCodes: [] },
    phones: [],
  });

  if (!owner) return skipped('no_recipients');
  if (!qualified) return skipped('not_qualified');

  const mode = dailyQualified <= config.allMaxPerDay ? 'all' : 'owner';
  const phones = [...new Set((mode === 'all' ? activeOwners : [owner])
    .map(({ personId }) => config.recipients.get(personId))
    .filter((phone): phone is string => phone !== undefined && /^55\d{10,11}$/.test(phone)))];
  if (!phones.length) return skipped('no_recipients', mode);
  if (hourlyAlerts >= config.maxPerHour) return skipped('capped', mode);

  return {
    // If processing stops after commit, the lead remains visible with a failed alert.
    initial: { status: 'failed', mode, recipients: phones.length, okCount: 0, errorCodes: [] },
    phones,
  };
}
