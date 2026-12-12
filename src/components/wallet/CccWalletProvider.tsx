"use client";

import React, {
  Component,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import type { WalletBridgeState } from "./CccWalletInner";

const CccWalletInner = dynamic(() => import("./CccWalletInner"), {
  ssr: false,
});

interface WalletErrorBoundaryProps {
  children: ReactNode;
}

interface WalletErrorBoundaryState {
  hasError: boolean;
}

class WalletErrorBoundary extends Component<
  WalletErrorBoundaryProps,
  WalletErrorBoundaryState
> {
  constructor(props: WalletErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): WalletErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    // Keep storefront functional even if browser blocks custom elements / wallet extensions
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

const WalletContext = createContext<WalletBridgeState>({
  ready: false,
  connected: false,
  address: null,
  walletName: null,
  open: () => {},
  disconnect: () => {},
});

export function useKeydropWallet(): WalletBridgeState {
  return useContext(WalletContext);
}

export function CccWalletProvider({ children }: { children: ReactNode }) {
  const [bridgeState, setBridgeState] = useState<WalletBridgeState | null>(null);
  const [pendingOpen, setPendingOpen] = useState(false);

  const handleChange = useCallback((next: WalletBridgeState) => {
    setBridgeState(next);
  }, []);

  const clearPendingOpen = useCallback(() => {
    setPendingOpen(false);
  }, []);

  const contextValue = useMemo<WalletBridgeState>(() => {
    if (bridgeState) {
      return bridgeState;
    }
    return {
      ready: false,
      connected: false,
      address: null,
      walletName: null,
      open: () => setPendingOpen(true),
      disconnect: () => {},
    };
  }, [bridgeState]);

  return (
    <WalletContext.Provider value={contextValue}>
      <WalletErrorBoundary>
        <CccWalletInner
          onChange={handleChange}
          pendingOpen={pendingOpen}
          onClearPendingOpen={clearPendingOpen}
        />
      </WalletErrorBoundary>
      {children}
    </WalletContext.Provider>
  );
}
