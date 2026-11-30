"use client";

import React, { useMemo, useState } from "react";
import {
  acceptFriendRequest,
  declineOrCancelFriendRequest,
  removeFriend,
  sendFriendRequestByUsername,
} from "../lib/friends";
import { getPrerequisitesMap, getSubjectNamesMap, LISTADO_MATERIAS } from "../utils/planDeEstudios";
import type { FriendRequestDoc, FriendView, PublicProfile, SubjectStatus } from "../types";

const ALL_SUBJECT_IDS: number[] = LISTADO_MATERIAS.split("\n")
  .map((line) => parseInt(line.trim().split(":")[0], 10))
  .filter((id) => !Number.isNaN(id));

function isPrereqMet(status: SubjectStatus | undefined): boolean {
  return status === "Aprobada" || status === "Final";
}

interface FriendsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentUid: string | null;
  myUsername: string | null;
  myEnCursoIds: number[];
  mySubjectStatuses: Record<number, SubjectStatus>;
  friends: FriendView[];
  requests: FriendRequestDoc[];
  requestProfiles: Record<string, PublicProfile>;
  onOpenFriendMap: (friend: FriendView) => void;
  onOpenProfileSettings: () => void;
  onSignIn?: () => void;
  onToast: (msg: string) => void;
}

export default function FriendsDrawer({
  isOpen,
  onClose,
  currentUid,
  myUsername,
  myEnCursoIds,
  mySubjectStatuses,
  friends,
  requests,
  requestProfiles,
  onOpenFriendMap,
  onOpenProfileSettings,
  onSignIn,
  onToast,
}: FriendsDrawerProps) {
  const [targetUsername, setTargetUsername] = useState("");
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [busyPairId, setBusyPairId] = useState<string | null>(null);
  const [confirmRemovePairId, setConfirmRemovePairId] = useState<string | null>(null);
  const [expandedTogether, setExpandedTogether] = useState<Record<string, boolean>>({});

  const subjectNamesMap = useMemo(() => getSubjectNamesMap(), []);
  const prereqsMap = useMemo(() => getPrerequisitesMap(), []);
  const myEnCursoSet = useMemo(() => new Set(myEnCursoIds), [myEnCursoIds]);

  const incomingRequests = useMemo(
    () => (currentUid ? requests.filter((r) => r.toUid === currentUid) : []),
    [requests, currentUid]
  );
  const outgoingRequests = useMemo(
    () => (currentUid ? requests.filter((r) => r.fromUid === currentUid) : []),
    [requests, currentUid]
  );

  if (!isOpen) return null;

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUid) return;
    setSendFeedback(null);
    setSending(true);
    try {
      const { targetProfile } = await sendFriendRequestByUsername(currentUid, targetUsername);
      setTargetUsername("");
      setSendFeedback({
        type: "ok",
        text: `Solicitud enviada a @${targetProfile.username}.`,
      });
    } catch (err: unknown) {
      const code = err instanceof Error ? err.message : "";
      let text = "No se pudo enviar la solicitud.";
      if (code === "USER_NOT_FOUND") text = "No hay ningún usuario con ese nombre.";
      else if (code === "SELF_REQUEST") text = "¿En serio? Bueno, mejor solo que mal acompañado...";
      else if (code === "REQUESTS_DISABLED") text = "Este usuario tiene desactivadas las solicitudes. Mejor no molestar...";
      else if (code === "ALREADY_FRIENDS") text = "Ese usuario ya es tu amigo. Si tanto te interesa su amistad, invitalo a unos mates.";
      else if (code === "REQUEST_ALREADY_SENT") text = "No seas manija, todavía no te aceptó.";
      else if (code === "INCOMING_REQUEST_EXISTS") {
        text = "Ese usuario ya te envió una solicitud y está triste esperando que le aceptes (pista: podés hacerlo abajo).";
      } else if (code) {
        text = code;
      }
      setSendFeedback({ type: "error", text });
    } finally {
      setSending(false);
    }
  };

  const handleAccept = async (req: FriendRequestDoc) => {
    if (!currentUid) return;
    setBusyPairId(req.pairId);
    try {
      await acceptFriendRequest(currentUid, req.fromUid);
      onToast("¡Nuevo amigo agregado!");
    } catch {
      onToast("No se pudo aceptar la solicitud.");
    } finally {
      setBusyPairId(null);
    }
  };

  const handleDeclineOrCancel = async (pairId: string, label: string) => {
    setBusyPairId(pairId);
    try {
      await declineOrCancelFriendRequest(pairId);
      onToast(label);
    } catch {
      onToast("No se pudo actualizar la solicitud.");
    } finally {
      setBusyPairId(null);
    }
  };

  const handleRemoveFriend = async (pairId: string) => {
    setBusyPairId(pairId);
    try {
      await removeFriend(pairId);
      setConfirmRemovePairId(null);
      onToast("Amigo eliminado. Auch.");
    } catch {
      onToast("No se pudo eliminar al amigo por algún error. Qué relación tóxica...");
    } finally {
      setBusyPairId(null);
    }
  };

  return (
    <div className="friends-drawer-backdrop" onClick={onClose}>
      <aside
        className="friends-drawer glass-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Amigos"
      >
        <div className="friends-drawer-header">
          <div>
            <h2 className="friends-drawer-title">Amigos</h2>
            {myUsername && (
              <div className="friends-drawer-subtitle">Tu usuario: @{myUsername}</div>
            )}
          </div>
          <div className="friends-drawer-header-actions">
            {currentUid && (
              <button
                type="button"
                className="social-btn secondary small"
                onClick={onOpenProfileSettings}
                title="Perfil y privacidad"
              >
                ⚙️ Privacidad
              </button>
            )}
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Cerrar panel de amigos"
            >
              ✕
            </button>
          </div>
        </div>

        {!currentUid ? (
          <div className="friends-empty-state">
            <p>Iniciá sesión con Google para agregar amigos y ver qué materias están cursando juntos.</p>
            {onSignIn && (
              <button type="button" className="social-btn primary" onClick={onSignIn}>
                Iniciar sesión con Google
              </button>
            )}
          </div>
        ) : (
          <div className="friends-drawer-body">
            {/* Add friend form */}
            <form onSubmit={handleSendRequest} className="add-friend-form">
              <div className="add-friend-input-row">
                <div className="username-input-wrap flex-1">
                  <span className="username-prefix">@</span>
                  <input
                    type="text"
                    className="social-input username-input"
                    placeholder="Agregar por usuario..."
                    value={targetUsername}
                    onChange={(e) => {
                      setTargetUsername(e.target.value.toLowerCase());
                      if (sendFeedback) setSendFeedback(null);
                    }}
                    maxLength={21}
                    autoComplete="off"
                  />
                </div>
                <button
                  type="submit"
                  className="social-btn primary"
                  disabled={sending || !targetUsername.trim()}
                >
                  {sending ? "..." : "Agregar"}
                </button>
              </div>
              {sendFeedback && (
                <div
                  className={`add-friend-feedback ${sendFeedback.type === "ok" ? "ok" : "error"
                    }`}
                >
                  {sendFeedback.text}
                </div>
              )}
            </form>

            {/* Incoming requests */}
            {incomingRequests.length > 0 && (
              <section className="friends-section">
                <h3 className="friends-section-title">
                  Solicitudes recibidas ({incomingRequests.length})
                </h3>
                <div className="friends-list">
                  {incomingRequests.map((req) => {
                    const sender = requestProfiles[req.fromUid];
                    const isBusy = busyPairId === req.pairId;
                    return (
                      <div key={req.pairId} className="friend-request-card">
                        <div className="friend-identity">
                          {sender?.photoURL ? (
                            <img
                              src={sender.photoURL}
                              alt={sender.displayName}
                              className="friend-avatar"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <span className="friend-avatar-fallback">
                              {(sender?.displayName || "?").charAt(0).toUpperCase()}
                            </span>
                          )}
                          <div className="friend-name-block">
                            <span className="friend-display-name">
                              {sender?.displayName || "Usuario"}
                            </span>
                            <span className="friend-username">
                              @{sender?.username || "..."}
                            </span>
                          </div>
                        </div>
                        <div className="friend-request-actions">
                          <button
                            type="button"
                            className="social-btn primary small"
                            disabled={isBusy}
                            onClick={() => handleAccept(req)}
                          >
                            Aceptar
                          </button>
                          <button
                            type="button"
                            className="social-btn secondary small"
                            disabled={isBusy}
                            onClick={() =>
                              handleDeclineOrCancel(req.pairId, "Solicitud rechazada.")
                            }
                          >
                            Rechazar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Outgoing requests */}
            {outgoingRequests.length > 0 && (
              <section className="friends-section">
                <h3 className="friends-section-title">
                  Solicitudes enviadas ({outgoingRequests.length})
                </h3>
                <div className="friends-list">
                  {outgoingRequests.map((req) => {
                    const target = requestProfiles[req.toUid];
                    const isBusy = busyPairId === req.pairId;
                    return (
                      <div key={req.pairId} className="friend-request-card compact">
                        <div className="friend-identity">
                          <div className="friend-name-block">
                            <span className="friend-display-name">
                              {target?.displayName || "Usuario"}
                            </span>
                            <span className="friend-username">
                              @{target?.username || "..."} · Pendiente
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="social-btn secondary small"
                          disabled={isBusy}
                          onClick={() =>
                            handleDeclineOrCancel(req.pairId, "Solicitud cancelada.")
                          }
                        >
                          Cancelar
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Friends list */}
            <section className="friends-section">
              <h3 className="friends-section-title">
                Amigos ({friends.length})
              </h3>
              {friends.length === 0 ? (
                <div className="friends-empty-hint">
                  No tenés amigos :(<br />
                  Buscá a tu nuevo bestie por su @usuario arriba.
                </div>
              ) : (
                <div className="friends-list">
                  {friends.map((friend) => {
                    const enCursoIds = friend.snapshot?.enCursoIds || [];
                    const sortedEnCurso = [...enCursoIds].sort((a, b) => {
                      const aMatch = myEnCursoSet.has(a) ? 0 : 1;
                      const bMatch = myEnCursoSet.has(b) ? 0 : 1;
                      return aMatch - bMatch;
                    });
                    const matchCount = enCursoIds.filter((id) => myEnCursoSet.has(id)).length;
                    const isBusy = busyPairId === friend.pairId;
                    const isConfirmingRemove = confirmRemovePairId === friend.pairId;
                    const isTogetherExpanded = Boolean(expandedTogether[friend.pairId]);
                    const careerPercent =
                      friend.profile.allowViewMap && friend.snapshot?.subjectStatuses
                        ? Math.round(
                          (ALL_SUBJECT_IDS.filter(
                            (id) => friend.snapshot?.subjectStatuses?.[String(id)] === "Aprobada"
                          ).length /
                            ALL_SUBJECT_IDS.length) *
                          100
                        )
                        : null;

                    const canTakeTogetherIds = friend.profile.allowViewMap
                      ? ALL_SUBJECT_IDS.filter((id) => {
                        const myStatus = mySubjectStatuses[id] || "No cursada";
                        const friendStatus = friend.snapshot?.subjectStatuses?.[String(id)] || "No cursada";
                        if (myStatus !== "No cursada" || friendStatus !== "No cursada") return false;
                        const prereqs = prereqsMap[id] || [];
                        return prereqs.every(
                          (pId) =>
                            isPrereqMet(mySubjectStatuses[pId]) &&
                            isPrereqMet(friend.snapshot?.subjectStatuses?.[String(pId)])
                        );
                      })
                      : [];

                    return (
                      <div key={friend.pairId} className="friend-card">
                        <div className="friend-card-top">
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
                              <span className="friend-display-name">
                                {friend.profile.displayName}
                              </span>
                              <span className="friend-username">
                                @{friend.profile.username || "sin-usuario"}
                                {careerPercent !== null && (
                                  <span className="friend-career-pill">
                                    {careerPercent}%
                                  </span>
                                )}
                                {friend.profile.allowViewPromedio &&
                                  friend.snapshot?.promedio && (
                                    <span className="friend-promedio-pill">
                                      {friend.snapshot.promedio}
                                    </span>
                                  )}
                              </span>
                            </div>
                          </div>

                          <div className="friend-card-actions">
                            {friend.profile.allowViewMap ? (
                              <button
                                type="button"
                                className="social-btn secondary small"
                                onClick={() => onOpenFriendMap(friend)}
                                title="Ver mapa de correlatividades"
                              >
                                🗺️ Ver mapa
                              </button>
                            ) : (
                              <span className="friend-private-tag" title="El usuario desactivó compartir su mapa">
                                🔒 Mapa privado
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="friend-encurso-block">
                          <div className="friend-encurso-header">
                            <span>En curso ({enCursoIds.length})</span>
                            {matchCount > 0 && (
                              <span className="friend-match-count">
                                ★ {matchCount} en común
                              </span>
                            )}
                          </div>
                          {sortedEnCurso.length === 0 ? (
                            <div className="friend-no-encurso">
                              No está cursando nada (o colgó en marcarlo en la página)
                            </div>
                          ) : (
                            <div className="friend-encurso-chips">
                              {sortedEnCurso.map((id) => {
                                const isMatch = myEnCursoSet.has(id);
                                const name = subjectNamesMap[id] || `Materia ${id}`;
                                return (
                                  <span
                                    key={id}
                                    className={`friend-subject-chip ${isMatch ? "match" : ""}`}
                                    title={isMatch ? "También la estás cursando vos" : name}
                                  >
                                    {isMatch && <span className="match-star">★</span>}
                                    {name}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {friend.profile.allowViewMap && (
                          <div className="friend-together-block">
                            <button
                              type="button"
                              className="friend-together-toggle"
                              onClick={() =>
                                setExpandedTogether((prev) => ({
                                  ...prev,
                                  [friend.pairId]: !prev[friend.pairId],
                                }))
                              }
                            >
                              <span>{isTogetherExpanded ? "▾" : "▸"} Podrían cursar juntos... ({canTakeTogetherIds.length})</span>
                            </button>
                            {isTogetherExpanded && (
                              canTakeTogetherIds.length === 0 ? (
                                <div className="friend-no-encurso">
                                  No tienen materias disponibles en común para cursar.
                                </div>
                              ) : (
                                <div className="friend-encurso-chips">
                                  {canTakeTogetherIds.map((id) => (
                                    <span key={id} className="friend-subject-chip together">
                                      {subjectNamesMap[id] || `Materia ${id}`}
                                    </span>
                                  ))}
                                </div>
                              )
                            )}
                          </div>
                        )}

                        <div className="friend-card-footer">
                          {isConfirmingRemove ? (
                            <div className="friend-remove-confirm">
                              <span>¿Eliminar de tus amigos?</span>
                              <button
                                type="button"
                                className="social-btn danger small"
                                disabled={isBusy}
                                onClick={() => handleRemoveFriend(friend.pairId)}
                              >
                                Sí, eliminar
                              </button>
                              <button
                                type="button"
                                className="social-btn secondary small"
                                disabled={isBusy}
                                onClick={() => setConfirmRemovePairId(null)}
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="friend-remove-link"
                              onClick={() => setConfirmRemovePairId(friend.pairId)}
                            >
                              Eliminar amigo
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </aside>
    </div>
  );
}
