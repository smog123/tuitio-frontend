"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { env } from "@/lib/env";
import { rolesFor, type Role } from "@/lib/quickActions";
import { freighterSigner } from "./WalletProvider";

async function isEscrowAdmin(address: string): Promise<boolean> {
  // Loaded on demand: this hook runs on every page, and the stellar-sdk should
  // not be part of the bundle for visitors without a wallet.
  const { escrowClient } = await import("@/lib/contracts");
  const client = await escrowClient(
    address,
    freighterSigner(env.networkPassphrase, address),
  );
  const tx = await client.get_config();
  return tx.result.admin === address;
}

/**
 * Roles held by the connected wallet, or null while they are being looked up.
 * A lookup that fails counts as not holding that role: this only decides which
 * shortcuts to show, and the contract still enforces who may act.
 */
export function useWalletRoles(address: string | null): Role[] | null {
  const [resolved, setResolved] = useState<{ address: string; roles: Role[] } | null>(
    null,
  );

  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    void Promise.all([
      api.institution(address).then(
        () => true,
        () => false,
      ),
      isEscrowAdmin(address).catch(() => false),
      api.grants({ sponsor: address }).then(
        (grants) => grants.length > 0,
        () => false,
      ),
    ]).then(([isInstitution, isAdmin, hasFundedGrants]) => {
      if (cancelled) return;
      setResolved({
        address,
        roles: rolesFor({ isInstitution, isAdmin, hasFundedGrants }),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [address]);

  if (!address) return ["sponsor"];
  // Ignore roles resolved for a previously connected address.
  return resolved?.address === address ? resolved.roles : null;
}
