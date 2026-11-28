"use client";

import React, { useMemo } from "react";
import SubjectGraphMap from "./SubjectGraphMap";
import type { FriendView, SubjectStatus } from "../types";

interface FriendMapModalProps {
  friend: FriendView | null;
  semester: number;
  onClose: () => void;
}

export default function FriendMapModal({
  friend,
  semester,
  onClose,
}: FriendMapModalProps) {
  const friendStatuses = useMemo(() => {
    const out: Record<number, SubjectStatus> = {};
    if (!friend?.snapshot?.subjectStatuses) return out;
    for (const [k, v] of Object.entries(friend.snapshot.subjectStatuses)) {
      const id = Number(k);
      if (!Number.isNaN(id)) out[id] = v;
    }
    return out;
  }, [friend]);

  if (!friend) return null;

  return (
    <div className="friend-map-modal-backdrop" onClick={onClose}>
      <div
        className="friend-map-modal glass-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Mapa de ${friend.profile.displayName}`}
      >
        <div className="friend-map-modal-header">
          <div className="friend-identity">
            {friend.profile.photoURL ? (
              <img
                src={friend.profile.photoURL}
                alt={friend.profile.displayName}
                className="friend-avatar"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="friend-avatar-fallback">
                {friend.profile.displayName.charAt(0).toUpperCase()}
              </span>
            )}
            <div className="friend-name-block">
              <h2 className="friend-map-modal-title">
                Mapa de {friend.profile.displayName}
              </h2>
              <span className="friend-username">
                @{friend.profile.username}
                {friend.profile.allowViewPromedio && friend.snapshot?.promedio && (
                  <span className="friend-promedio-pill">
                    Promedio {friend.snapshot.promedio}
                  </span>
                )}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Cerrar mapa de amigo"
          >
            ✕
          </button>
        </div>

        <div className="friend-map-modal-body">
          <SubjectGraphMap
            subjectStatuses={friendStatuses}
            recommendedMap={{}}
            availableMap={{}}
            semester={semester}
            readOnly
          />
        </div>
      </div>
    </div>
  );
}
