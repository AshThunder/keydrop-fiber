"use client";

import { useEffect, useState } from "react";
import { ccc } from "@ckb-ccc/connector-react";

export interface WalletBridgeState {
  ready: boolean;
  connected: boolean;
  address: string | null;
  walletName: string | null;
  open: () => void;
  disconnect: () => void;
}

function CccStateBridge({
  onChange,
  pendingOpen,
  onClearPendingOpen,
}: {
  onChange: (state: WalletBridgeState) => void;
  pendingOpen: boolean;
  onClearPendingOpen: () => void;
}) {
  const { open, disconnect, wallet, signerInfo } = ccc.useCcc();
  const signer = ccc.useSigner();
  const [address, setAddress] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!signer) {
      setAddress(null);
      return;
    }
    signer
      .getRecommendedAddress()
      .then((addr) => {
        if (active) setAddress(addr);
      })
      .catch(() => {
        if (active) setAddress(null);
      });
    return () => {
      active = false;
    };
  }, [signer]);

  useEffect(() => {
    onChange({
      ready: true,
      connected: Boolean(wallet && (address || signerInfo)),
      address,
      walletName: wallet?.name ?? null,
      open: () => {
        void open();
      },
      disconnect: () => {
        void disconnect();
      },
    });
  }, [wallet, address, signerInfo, open, disconnect, onChange]);

  useEffect(() => {
    if (pendingOpen) {
      onClearPendingOpen();
      void open();
    }
  }, [pendingOpen, onClearPendingOpen, open]);

  return null;
}

export default function CccWalletInner({
  onChange,
  pendingOpen,
  onClearPendingOpen,
}: {
  onChange: (state: WalletBridgeState) => void;
  pendingOpen: boolean;
  onClearPendingOpen: () => void;
}) {
  return (
    <ccc.Provider
      name="Keydrop"
      hideMark
      connectorProps={{
        style: {
          "--background": "#111317",
          "--divider": "rgba(255,255,255,0.08)",
          "--btn-primary": "#10B981",
          "--btn-primary-hover": "#059669",
          "--btn-secondary": "#181B22",
          "--btn-secondary-hover": "#1F232D",
          "--icon-primary": "#F4F5F7",
          "--icon-secondary": "#A1A7B3",
          color: "#F4F5F7",
          "--tip-color": "#A1A7B3",
        } as React.CSSProperties,
      }}
    >
      <CccStateBridge
        onChange={onChange}
        pendingOpen={pendingOpen}
        onClearPendingOpen={onClearPendingOpen}
      />
    </ccc.Provider>
  );
}
