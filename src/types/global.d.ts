import type {
  GeniisEmbedContext,
  GeniisEmbedSessionResponse,
  GeniisEmbedTab,
  GeniisFullLaunchResponse,
} from '../../shared/types';

export interface GeniisModalOpenOptions {
  siteId?: string;
  targetTab?: GeniisEmbedTab;
  lang?: 'fr' | 'en';
  context?: GeniisEmbedContext;
  sessionUrl?: string;
  fullLaunchEndpoint?: string;
  forceReload?: boolean;
  wpAjax?: { ajaxUrl: string; nonce: string; postId?: number };
  sessionProvider?: (payload: Record<string, unknown>) => Promise<GeniisEmbedSessionResponse>;
  fullLaunchProvider?: (payload: Record<string, unknown>) => Promise<GeniisFullLaunchResponse>;
  onConfigureBridge?: () => void;
  onAction?: (action: string, payload?: Record<string, unknown>) => void;
  onInsertContent?: (payload?: Record<string, unknown>) => boolean | Promise<boolean>;
  onClose?: () => void;
}

export interface GeniisModalApi {
  __v?: string;
  open: (opts?: GeniisModalOpenOptions) => void;
  close: () => void;
  minimize: () => void;
  restore: () => void;
  refreshSession: () => void;
  selectTab: (tab: GeniisEmbedTab) => void;
  getState: () => { open: boolean; minimized: boolean; siteId: string; targetTab: string; ready: boolean };
}

declare global {
  interface Window {
    GeniisModal?: GeniisModalApi;
    __GSEO_TOKEN__?: string | null;
  }
}
