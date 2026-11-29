"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  checkUsernameAvailability,
  normalizeUsername,
  saveUserProfileAndUsername,
  validateDisplayName,
  validateUsername,
} from "../lib/friends";
import type { PrivacySettings, PublicProfile } from "../types";

const EXAMPLE_USERNAMES = [
  "edgardo.goat",
  "cmaidana2611",
  "jair912",
  "elruso67",
  "agusk-elegirmaterias",
  "rosa",
  "max.power",
  "SrThompson",
  "elpeladodesisop",
  "Drako",
  "vibecoder777",
];

interface ProfileSetupModalProps {
  isOpen: boolean;
  isOnboarding: boolean;
  uid: string;
  photoURL: string | null;
  defaultDisplayName: string;
  currentProfile: PublicProfile | null;
  onClose: () => void;
  onSaved: (profile: PublicProfile) => void;
  onSignOut?: () => void;
}

export default function ProfileSetupModal({
  isOpen,
  isOnboarding,
  uid,
  photoURL,
  defaultDisplayName,
  currentProfile,
  onClose,
  onSaved,
  onSignOut,
}: ProfileSetupModalProps) {
  const [username, setUsername] = useState(currentProfile?.username || "");
  const [displayName, setDisplayName] = useState(
    currentProfile?.displayName || defaultDisplayName || "Estudiante"
  );
  const [privacy, setPrivacy] = useState<PrivacySettings>({
    allowFriendRequests: currentProfile?.allowFriendRequests ?? true,
    allowViewMap: currentProfile?.allowViewMap ?? true,
    allowViewPromedio: currentProfile?.allowViewPromedio ?? false,
  });
  const [availabilityCheck, setAvailabilityCheck] = useState<{
    checkedFor: string;
    available: boolean;
    message: string;
  } | null>(null);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || username) return;
    const interval = setInterval(() => {
      setPlaceholderIndex((prev) => {
        if (EXAMPLE_USERNAMES.length <= 1) return 0;
        let next = Math.floor(Math.random() * EXAMPLE_USERNAMES.length);
        if (next === prev) {
          next = (prev + 1) % EXAMPLE_USERNAMES.length;
        }
        return next;
      });
    }, 3000);
    return () => clearInterval(interval);
  }, [isOpen, username]);

  const normalizedUsername = useMemo(() => normalizeUsername(username), [username]);
  const formatError = useMemo(
    () => (normalizedUsername ? validateUsername(normalizedUsername) : null),
    [normalizedUsername]
  );

  const shouldCheckRemote = Boolean(
    isOpen &&
    normalizedUsername &&
    !formatError &&
    normalizedUsername !== currentProfile?.username
  );

  useEffect(() => {
    if (!shouldCheckRemote) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setCheckingUsername(true);
      try {
        const res = await checkUsernameAvailability(normalizedUsername, uid);
        if (cancelled) return;
        setAvailabilityCheck({
          checkedFor: normalizedUsername,
          available: res.available,
          message: res.available
            ? `@${res.normalized} disponible`
            : res.error || "No disponible",
        });
      } catch {
        if (!cancelled) {
          setAvailabilityCheck(null);
        }
      } finally {
        if (!cancelled) setCheckingUsername(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [shouldCheckRemote, normalizedUsername, uid]);

  if (!isOpen) return null;

  let usernameStatus: { type: "idle" | "ok" | "error"; message?: string } = { type: "idle" };
  if (normalizedUsername) {
    if (formatError) {
      usernameStatus = { type: "error", message: formatError };
    } else if (currentProfile?.username && normalizedUsername === currentProfile.username) {
      usernameStatus = { type: "ok", message: "Tu usuario actual" };
    } else if (availabilityCheck && availabilityCheck.checkedFor === normalizedUsername) {
      usernameStatus = {
        type: availabilityCheck.available ? "ok" : "error",
        message: availabilityCheck.message,
      };
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const uErr = validateUsername(normalizedUsername);
    if (uErr) {
      setFormError(uErr);
      return;
    }
    const dErr = validateDisplayName(displayName);
    if (dErr) {
      setFormError(dErr);
      return;
    }

    setSaving(true);
    try {
      const saved = await saveUserProfileAndUsername({
        uid,
        username: normalizedUsername,
        displayName,
        photoURL,
        privacy,
      });
      onSaved(saved);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "USERNAME_TAKEN") {
        setFormError("Ese nombre de usuario ya está en uso. Elegí otro.");
      } else if (msg) {
        setFormError(msg);
      } else {
        setFormError("No se pudo guardar el perfil. Intentá nuevamente.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="social-modal-backdrop"
      onClick={() => {
        if (!isOnboarding && !saving) onClose();
      }}
    >
      <div
        className="social-modal glass-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
      >
        <div className="social-modal-header">
          <div>
            <h2 id="profile-modal-title" className="social-modal-title">
              {isOnboarding ? "Elegí tu nombre de usuario" : "Perfil y privacidad"}
            </h2>
            <p className="social-modal-subtitle">
              {isOnboarding
                ? "Para usar la app con tu cuenta de Google y agregar amigos, elegí un @usuario único y cómo querés que te vean."
                : "Actualizá tu @usuario, nombre visible y quién puede ver tu información."}
            </p>
          </div>
          {!isOnboarding && (
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Cerrar"
            >
              ✕
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="social-form">
          <div className="social-field">
            <label htmlFor="profile-username-input" className="social-label">
              Nombre de usuario
            </label>
            <div className="username-input-wrap">
              <span className="username-prefix">@</span>
              <input
                id="profile-username-input"
                type="text"
                className="social-input username-input"
                placeholder={`ej: ${EXAMPLE_USERNAMES[placeholderIndex]}`}
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                maxLength={20}
                autoComplete="off"
                autoFocus={isOnboarding}
                required
              />
            </div>
            <div className="social-field-hint">
              {checkingUsername ? (
                <span className="hint-muted">Verificando disponibilidad...</span>
              ) : usernameStatus.type === "ok" ? (
                <span className="hint-ok">✓ {usernameStatus.message}</span>
              ) : (
                <span className="hint-error">{usernameStatus.message}</span>
              )}
            </div>
          </div>

          <div className="social-field">
            <label htmlFor="profile-displayname-input" className="social-label">
              Nombre visible
            </label>
            <input
              id="profile-displayname-input"
              type="text"
              className="social-input"
              placeholder="Tu nombre o apodo"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={40}
              required
            />
          </div>

          <div className="social-privacy-section">
            <div className="social-label">Privacidad</div>

            <label className="privacy-toggle-row">
              <div className="privacy-toggle-text">
                <span className="privacy-toggle-title">Permitir solicitudes de amistad</span>
                <span className="privacy-toggle-desc">
                  Otros usuarios pueden buscarte por @usuario y enviarte solicitud.
                </span>
              </div>
              <input
                type="checkbox"
                className="privacy-checkbox"
                checked={privacy.allowFriendRequests}
                onChange={(e) =>
                  setPrivacy((p) => ({ ...p, allowFriendRequests: e.target.checked }))
                }
              />
            </label>

            <label className="privacy-toggle-row">
              <div className="privacy-toggle-text">
                <span className="privacy-toggle-title">Permitir ver mi mapa de correlatividades</span>
                <span className="privacy-toggle-desc">
                  Tus amigos pueden ver tu mapa de materias. Si lo desactivás, igual van a ver qué materias estás cursando.
                </span>
              </div>
              <input
                type="checkbox"
                className="privacy-checkbox"
                checked={privacy.allowViewMap}
                onChange={(e) =>
                  setPrivacy((p) => ({ ...p, allowViewMap: e.target.checked }))
                }
              />
            </label>

            <label className="privacy-toggle-row">
              <div className="privacy-toggle-text">
                <span className="privacy-toggle-title">Permitir ver mi promedio</span>
                <span className="privacy-toggle-desc">
                  Muestra tu promedio a tus amigos.
                </span>
              </div>
              <input
                type="checkbox"
                className="privacy-checkbox"
                checked={privacy.allowViewPromedio}
                onChange={(e) =>
                  setPrivacy((p) => ({ ...p, allowViewPromedio: e.target.checked }))
                }
              />
            </label>
          </div>

          {formError && <div className="social-form-error">{formError}</div>}

          <div className="social-modal-actions">
            {isOnboarding && onSignOut && (
              <button
                type="button"
                className="social-btn secondary"
                onClick={onSignOut}
                disabled={saving}
              >
                Cerrar sesión
              </button>
            )}
            {!isOnboarding && (
              <button
                type="button"
                className="social-btn secondary"
                onClick={onClose}
                disabled={saving}
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              className="social-btn primary"
              disabled={saving || checkingUsername || usernameStatus.type === "error"}
            >
              {saving ? "Guardando..." : isOnboarding ? "Confirmar y continuar" : "Guardar cambios"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
