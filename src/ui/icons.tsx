import type { ReactNode } from 'react';

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

/** Three drops landing: the mix. */
export const MixIcon = () => (
  <Icon>
    <path d="M3 16.5c1.6-1.4 3.2-1.4 4.8 0s3.2 1.4 4.8 0 3.2-1.4 4.8 0 2.4 1.2 3.6.6" />
    <path d="M3 20.4c1.6-1.4 3.2-1.4 4.8 0s3.2 1.4 4.8 0 3.2-1.4 4.8 0 2.4 1.2 3.6.6" />
    <path d="M7 11.4a1.9 1.9 0 0 0 1.9-1.9C8.900 8.300 7 6 7 6S5.100 8.300 5.100 9.500A1.900 1.900 0 0 0 7 11.400ZM15.500 10a2.600 2.600 0 0 0 2.600-2.600C18.100 5.700 15.500 2.600 15.500 2.600s-2.600 3.100-2.600 4.800A2.600 2.600 0 0 0 15.500 10Z" />
  </Icon>
);
export const TimerIcon = () => (
  <Icon>
    <path d="M19.600 14.600A8 8 0 1 1 10.300 4a6.300 6.300 0 0 0 9.300 10.600Z" />
    <path d="M15.200 4.200h4l-4 4.600h4" />
  </Icon>
);
export const PauseIcon = () => (
  <Icon>
    <path d="M9 5.500v13M15 5.500v13" />
  </Icon>
);
export const PlayIcon = () => (
  <Icon>
    <path d="M8 5.800c0-.8.900-1.300 1.600-.9l9 6.200a1.100 1.100 0 0 1 0 1.800l-9 6.200c-.7.400-1.600-.1-1.600-.9Z" />
  </Icon>
);
export const FullscreenIcon = () => (
  <Icon>
    <path d="M4 9V6.500A2.500 2.500 0 0 1 6.500 4H9M15 4h2.500A2.500 2.500 0 0 1 20 6.500V9M20 15v2.500a2.500 2.500 0 0 1-2.500 2.500H15M9 20H6.500A2.500 2.500 0 0 1 4 17.500V15" />
  </Icon>
);
export const ExitFullscreenIcon = () => (
  <Icon>
    <path d="M9 4v2.500A2.500 2.500 0 0 1 6.500 9H4M20 9h-2.500A2.500 2.500 0 0 1 15 6.500V4M15 20v-2.500a2.500 2.500 0 0 1 2.500-2.500H20M4 15h2.500A2.500 2.500 0 0 1 9 17.500V20" />
  </Icon>
);
export const SettingsIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 3.500v2.700M12 17.800v2.700M3.500 12h2.700M17.800 12h2.700M6 6l1.900 1.900M16.100 16.100 18 18M18 6l-1.900 1.900M7.900 16.100 6 18" />
  </Icon>
);
export const CloseIcon = () => (
  <Icon>
    <path d="m7 7 10 10M17 7 7 17" />
  </Icon>
);
