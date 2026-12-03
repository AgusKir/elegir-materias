'use client';

import React, { useMemo, useState } from 'react';
import recursantesData from '../data/recursantes.json';
import { ParsedResultItem, SubjectStatus } from '../types';
import { PREVIOUS_SUBJECTS_3671 } from '../utils/planDeEstudios';
import {
  DAYS,
  DAYS_SHORT,
  getComisiones,
  isNoOfertada,
  parseComisionCode,
  TURNOS,
} from '../utils/horarios';
import {
  AvailabilityGrid,
  AvailabilityState,
  buildOptionsForSubject,
  createDefaultAvailability,
  GroupedComisionOption,
  ScheduleResultGroup,
  ScheduleSolution,
  SolvedAssignment,
  solveSchedules,
} from '../utils/scheduleSolver';

interface HorariosSectionProps {
  allSubjects: { id: number; nombre: string }[];
  prerequisitesMap: Record<number, number[]>;
  subjectStatuses: Record<number, SubjectStatus>;
  recommendedMap: Record<number, ParsedResultItem>;
  availableMap: Record<number, ParsedResultItem>;
  hasCalculated: boolean;
  semester: number;
}

const SOLUTIONS_PAGE_SIZE = 24;

function getPastelTheme(corchete: number | string) {
  if (corchete === '(i)' || corchete === 'i') {
    return {
      cardClass: 'pastel-info-soft',
      badgeClass: 'pastel-badge-info',
      label: '(i)',
    };
  }
  const val = typeof corchete === 'number' ? corchete : parseInt(String(corchete), 10);
  if (isNaN(val) || val <= 1) {
    return {
      cardClass: 'pastel-critical-soft',
      badgeClass: 'pastel-badge-critical',
      label: val <= 1 ? `${val}` : '1',
    };
  }
  if (val === 2) return { cardClass: 'pastel-orange-soft', badgeClass: 'pastel-badge-orange', label: '2' };
  if (val === 3) return { cardClass: 'pastel-yellow-soft', badgeClass: 'pastel-badge-yellow', label: '3' };
  if (val === 4) return { cardClass: 'pastel-green-light-soft', badgeClass: 'pastel-badge-green-light', label: '4' };
  if (val === 5) return { cardClass: 'pastel-green-dark-soft', badgeClass: 'pastel-badge-green-dark', label: '5' };
  return { cardClass: 'pastel-blue-soft', badgeClass: 'pastel-badge-blue', label: `${val}` };
}

function cycleAvailability(current: AvailabilityState): AvailabilityState {
  if (current === 'green') return 'yellow';
  if (current === 'yellow') return 'gray';
  return 'green';
}

function formatSolutionForClipboard(solution: ScheduleSolution): string {
  const lines = [
    `Opción de horario (${solution.subjectCount} materias — ${solution.yellowCount === 0
      ? '100% horarios preferidos'
      : `${solution.yellowCount} en horario a evitar`
    }):`,
    ...solution.assignments.map((a) => {
      const codes = a.option.codes.join(' / ');
      return `- ${a.subjectNombre} (${String(a.subjectId).padStart(4, '0')}) — Com. ${codes} — ${a.option.humanLabel}`;
    }),
  ];
  return lines.join('\n');
}

export default function HorariosSection({
  allSubjects,
  prerequisitesMap,
  subjectStatuses,
  recommendedMap,
  availableMap,
  hasCalculated,
  semester,
}: HorariosSectionProps) {
  const [availability, setAvailability] = useState<AvailabilityGrid>(() => createDefaultAvailability());
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [results, setResults] = useState<ScheduleResultGroup[] | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<number, boolean>>({});
  const [visibleCountByGroup, setVisibleCountByGroup] = useState<Record<number, number>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [subjectSearch, setSubjectSearch] = useState('');
  const [interactiveAssignments, setInteractiveAssignments] = useState<SolvedAssignment[]>([]);
  const [activeCell, setActiveCell] = useState<{ day: number; turno: number } | null>(null);

  // Compute all unlocked "No cursada" materias
  const unlockedSubjects = useMemo(() => {
    const isPrereqMet = (id: number) => {
      const st = subjectStatuses[id];
      return st === 'Aprobada' || st === 'Final' || st === 'En curso' || st === 'No la voy a cursar';
    };

    const is3671Conditional =
      semester === 1 &&
      subjectStatuses[3671] === 'No cursada' &&
      !PREVIOUS_SUBJECTS_3671.every(isPrereqMet) &&
      PREVIOUS_SUBJECTS_3671.every((pId) => {
        if (isPrereqMet(pId)) return true;
        const pPrereqs = prerequisitesMap[pId] || [];
        return pPrereqs.every(isPrereqMet);
      });

    const list = allSubjects
      .filter((subject) => {
        if (subjectStatuses[subject.id] !== 'No cursada') return false;
        const prereqs = prerequisitesMap[subject.id] || [];
        const prereqsOk = prereqs.every(isPrereqMet);
        const inAvailableMap = Boolean(availableMap[subject.id]);
        const cond3671 = subject.id === 3671 && is3671Conditional;
        return prereqsOk || inAvailableMap || cond3671;
      })
      .map((subject) => {
        const comisiones = getComisiones(subject.id);
        const codeStr = String(subject.id).padStart(4, '0');
        const isRecursantes = (recursantesData as string[]).includes(codeStr);
        const noOfertada = isNoOfertada(comisiones);
        const parsedComisiones = noOfertada
          ? []
          : comisiones
            .map((c) => parseComisionCode(c, subject.id))
            .filter((p): p is NonNullable<typeof p> => p !== null);

        const recInfo = recommendedMap[subject.id];
        const availInfo = availableMap[subject.id];
        const info = recInfo || availInfo || null;
        const isCond = Boolean(info?.isConditional) || (subject.id === 3671 && is3671Conditional);
        const conditionalMessage =
          info?.conditionalMessage ||
          (subject.id === 3671 && is3671Conditional
            ? 'Podrías cursarla si te anotás en cursada condicional y este mismo cuatri rendís las correlativas que te faltan. Para más información, contactate con el coordinador de la carrera.'
            : '');
        const criticidad = isCond ? 0 : info ? info.corchete : Number.MAX_SAFE_INTEGER;

        return {
          ...subject,
          comisiones,
          parsedComisiones,
          noOfertada,
          isRecursantes,
          isRecommended: Boolean(recInfo),
          info,
          isConditional: isCond,
          conditionalMessage,
          criticidad,
        };
      });

    // Sort in ascending criticidad (most critical first), then by ID
    list.sort((a, b) => {
      if (a.criticidad !== b.criticidad) return a.criticidad - b.criticidad;
      return a.id - b.id;
    });

    return list;
  }, [allSubjects, prerequisitesMap, subjectStatuses, recommendedMap, availableMap, semester]);

  const filteredSubjects = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return unlockedSubjects;
    return unlockedSubjects.filter(
      (s) => s.nombre.toLowerCase().includes(q) || String(s.id).padStart(4, '0').includes(q)
    );
  }, [unlockedSubjects, subjectSearch]);

  const handleToggleCell = (day: number, turno: number) => {
    if (day === 5 && turno === 2) return; // Saturday nights do not exist
    setAvailability((prev) =>
      prev.map((row, dIdx) =>
        dIdx === day ? row.map((cell, tIdx) => (tIdx === turno ? cycleAvailability(cell) : cell)) : row
      )
    );
  };

  const handleToggleSubject = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectRecommended = () => {
    const next = new Set<number>();
    unlockedSubjects.forEach((s) => {
      if (s.isRecommended && !s.noOfertada) next.add(s.id);
    });
    setSelectedIds(next);
  };

  const handleSelectAll = () => {
    const next = new Set<number>();
    unlockedSubjects.forEach((s) => {
      if (!s.noOfertada) next.add(s.id);
    });
    setSelectedIds(next);
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const resultsSectionRef = React.useRef<HTMLDivElement | null>(null);

  const handleCalculate = () => {
    const selectedInputs = unlockedSubjects
      .filter((s) => selectedIds.has(s.id) && !s.noOfertada)
      .map((s) => ({
        id: s.id,
        nombre: s.nombre,
        comisiones: s.comisiones,
      }));

    const solved = solveSchedules(selectedInputs, availability);
    setResults(solved);
    setActiveCell(null);
    setInteractiveAssignments(solved[0]?.solutions[0]?.assignments ?? []);
    setCollapsedGroups({});
    const initialVisible: Record<number, number> = {};
    solved.forEach((g) => {
      initialVisible[g.subjectCount] = SOLUTIONS_PAGE_SIZE;
    });
    setVisibleCountByGroup(initialVisible);
    setTimeout(() => {
      resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleCopySolution = async (solution: ScheduleSolution, key: string) => {
    const text = formatSolutionForClipboard(solution);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      // Fallback if clipboard API is unavailable
    }
  };

  const toggleGroupCollapsed = (subjectCount: number) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [subjectCount]: !prev[subjectCount],
    }));
  };

  const collapseAllGroups = (collapsed: boolean) => {
    if (!results) return;
    const next: Record<number, boolean> = {};
    results.forEach((g) => {
      next[g.subjectCount] = collapsed;
    });
    setCollapsedGroups(next);
  };

  return (
    <div className="horarios-section">
      <div
        className="glass-card"
        style={{
          padding: '12px 16px',
          borderLeft: '3px solid #10ba24ff',
          fontSize: '0.88rem',
          color: 'var(--text-secondary)',
        }}
      >
        Horarios del 3C26 (verano 2027). ¡Éxitos!
      </div>

      {/* 1. Availability Grid */}
      <section className="glass-card horarios-card">
        <div className="horarios-card-header">
          <div>
            <h3 className="horarios-title">1. Tu disponibilidad semanal</h3>
            <p className="horarios-subtitle">
              Hacé clic en cada bloque para cambiar tu preferencia de cursada.
            </p>
          </div>
          <button
            type="button"
            className="horarios-action-btn horarios-reset-btn"
            onClick={() => setAvailability(createDefaultAvailability())}
          >
            Todo verde
          </button>
        </div>

        <div className="horarios-legend">
          <span className="horarios-legend-item">
            <span className="horarios-dot green" /> Disponible
          </span>
          <span className="horarios-legend-item">
            <span className="horarios-dot yellow" /> Disponible (preferiría evitar)
          </span>
          <span className="horarios-legend-item">
            <span className="horarios-dot gray" /> No disponible
          </span>
        </div>

        <div className="horarios-grid-wrapper">
          <table className="horarios-grid-table">
            <thead>
              <tr>
                <th className="horarios-corner-cell">Turno</th>
                {DAYS.map((day) => (
                  <th key={day}>{day}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TURNOS.map((turno) => (
                <tr key={turno.index}>
                  <td className="horarios-row-label">
                    <span className="horarios-turno-name">{turno.label}</span>
                    <span className="horarios-turno-range">{turno.range}</span>
                  </td>
                  {DAYS.map((day, dayIdx) => {
                    const isSatNight = dayIdx === 5 && turno.index === 2;
                    const state = availability[dayIdx][turno.index];
                    return (
                      <td key={`${day}-${turno.index}`} className="horarios-cell-td">
                        <button
                          type="button"
                          disabled={isSatNight}
                          onClick={() => handleToggleCell(dayIdx, turno.index)}
                          className={`horarios-avail-cell ${isSatNight ? 'off' : state}`}
                          aria-label={`${day} ${turno.label}: ${isSatNight
                            ? 'No existe'
                            : state === 'green'
                              ? 'Disponible'
                              : state === 'yellow'
                                ? 'Preferiría evitar'
                                : 'No disponible'
                            }`}
                        >
                          {isSatNight
                            ? '—'
                            : state === 'green'
                              ? 'Disponible'
                              : state === 'yellow'
                                ? 'Evitar'
                                : 'Ocupado'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Unlocked Subjects Selection */}
      <section className="glass-card horarios-card">
        <div className="horarios-card-header">
          <div>
            <h3 className="horarios-title">
              2. Elegí las materias que estarías dispuesto a cursar ({unlockedSubjects.length} habilitadas)
            </h3>
            <p className="horarios-subtitle">
              {hasCalculated
                ? ''
                : 'Ejecutá "Calcular recomendación" en la Calculadora para resaltar las recomendadas y ordenarlas por criticidad.'}
            </p>
          </div>
          <div className="horarios-selection-actions">
            {hasCalculated && (
              <button
                type="button"
                className="horarios-action-btn"
                onClick={handleSelectRecommended}
              >
                Elegir recomendadas
              </button>
            )}
            <button type="button" className="horarios-action-btn" onClick={handleSelectAll}>
              Todas
            </button>
            <button type="button" className="horarios-action-btn" onClick={handleClearSelection}>
              Ninguna
            </button>
          </div>
        </div>

        <div className="horarios-subject-toolbar">
          <input
            type="text"
            className="search-input horarios-search-input"
            placeholder="Filtrar materias habilitadas por nombre o código..."
            value={subjectSearch}
            onChange={(e) => setSubjectSearch(e.target.value)}
          />
          <span className="horarios-selected-counter">
            Seleccionadas: <strong>{selectedIds.size}</strong>
          </span>
        </div>

        {filteredSubjects.length === 0 ? (
          <div className="horarios-empty-state">
            No tenés materias habilitadas en estado &quot;No cursada&quot; que coincidan con el filtro.
          </div>
        ) : (
          <div className="horarios-subject-list">
            {filteredSubjects.map((subject) => {
              const isSelected = selectedIds.has(subject.id);
              const pastel =
                hasCalculated && subject.isRecommended && subject.info
                  ? getPastelTheme(subject.info.displayCorchete ?? subject.info.corchete)
                  : null;

              return (
                <label
                  key={subject.id}
                  className={`horarios-subject-item ${isSelected ? 'selected' : ''} ${subject.noOfertada ? 'no-ofertada' : ''
                    } ${pastel ? pastel.cardClass : ''}`}
                >
                  <div className="horarios-subject-main">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={subject.noOfertada}
                      onChange={() => handleToggleSubject(subject.id)}
                      className="horarios-checkbox"
                    />
                    <span className="horarios-subject-code">
                      {String(subject.id).padStart(4, '0')}
                    </span>
                    <span className="horarios-subject-name">{subject.nombre}</span>

                    {hasCalculated && subject.info && (
                      <span
                        className={`node-pastel-badge ${getPastelTheme(subject.info.displayCorchete ?? subject.info.corchete).badgeClass
                          }`}
                        title={`Criticidad: [${subject.info.displayCorchete}]`}
                      >
                        [{subject.info.displayCorchete}]
                      </span>
                    )}

                    {subject.isRecommended && (
                      <span className="horarios-rec-pill">Recomendada</span>
                    )}
                    {subject.isRecursantes && !subject.noOfertada && (
                      <span
                        className="horarios-recursantes-warning"
                        style={{ display: 'block', width: '100%', marginTop: 4, fontSize: '0.78rem', color: '#fbbf24' }}
                      >
                        ⚠️ Si nunca la cursaste, probablemente no te salga en intraconsulta el día de la inscripción pero, si de verdad querés cursarla, podés intentar anotarte manual o por el reclamo del centro de estudiantes.
                      </span>
                    )}
                  </div>

                  <div className="horarios-subject-comisiones">
                    {subject.noOfertada ? (
                      <span className="horarios-no-ofertada-badge">
                        No ofertada este cuatrimestre
                      </span>
                    ) : (
                      subject.parsedComisiones.map((c) => (
                        <span key={c.code} className="horarios-comision-chip" title={c.humanLabel}>
                          <strong>{c.code}</strong> · {c.humanLabel}
                        </span>
                      ))
                    )}
                  </div>

                  {subject.isConditional && subject.conditionalMessage && (
                    <div className="horarios-cond-warning">
                      ℹ️ {subject.conditionalMessage}
                    </div>
                  )}
                </label>
              );
            })}
          </div>
        )}

        <div className="horarios-calc-footer">
          <button
            type="button"
            className="btn-primary horarios-calc-btn"
            disabled={selectedIds.size === 0}
            onClick={handleCalculate}
          >
            Calcular horario ({selectedIds.size}{' '}
            {selectedIds.size === 1 ? 'materia' : 'materias'})
          </button>
        </div>
      </section>

      {/* 3. Solver Results */}
      {results !== null && (
        <section className="horarios-results-container" ref={resultsSectionRef}>
          <div className="horarios-results-header">
            <h3 className="horarios-title">3. Opciones de horario</h3>
            {results.length > 1 && (
              <div className="horarios-collapse-actions">
                <button
                  type="button"
                  className="horarios-action-btn"
                  onClick={() => collapseAllGroups(false)}
                >
                  Expandir todo
                </button>
                <button
                  type="button"
                  className="horarios-action-btn"
                  onClick={() => collapseAllGroups(true)}
                >
                  Colapsar todo
                </button>
              </div>
            )}
          </div>

          {results.length === 0 ? (
            <div className="glass-card horarios-empty-state">
              No se encontró ninguna combinación posible con tu disponibilidad actual. Probá
              habilitar más bloques horarios o seleccionar otras materias.
            </div>
          ) : (
            <>
              {/* Interactive Timetable Editor */}
              <div className="glass-card horarios-card">
                <div className="horarios-card-header">
                  <div>
                    <h4 className="horarios-title">Armá o editá tu horario</h4>
                    <p className="horarios-subtitle">
                      Mostrando la mejor opción por defecto. Hacé clic en cualquier bloque para ver
                      y cambiar las materias disponibles en ese horario.
                    </p>
                  </div>
                  <div className="horarios-selection-actions">
                    <button
                      type="button"
                      className="horarios-action-btn"
                      onClick={() => {
                        setInteractiveAssignments(results[0]?.solutions[0]?.assignments ?? []);
                        setActiveCell(null);
                      }}
                    >
                      Restaurar mejor opción
                    </button>
                    <button
                      type="button"
                      className="horarios-action-btn"
                      onClick={() =>
                        handleCopySolution(
                          {
                            assignments: interactiveAssignments,
                            subjectCount: interactiveAssignments.length,
                            yellowCount: interactiveAssignments.reduce(
                              (acc, a) => acc + a.option.yellowCount,
                              0
                            ),
                            greenCount: interactiveAssignments.reduce(
                              (acc, a) => acc + a.option.greenCount,
                              0
                            ),
                          },
                          'interactive'
                        )
                      }
                    >
                      {copiedKey === 'interactive' ? '¡Copiado!' : 'Copiar'}
                    </button>
                  </div>
                </div>

                <div className="horarios-grid-wrapper">
                  <table className="horarios-result-table">
                    <thead>
                      <tr>
                        <th className="horarios-corner-cell">Turno</th>
                        {DAYS_SHORT.map((d) => (
                          <th key={d}>{d}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {TURNOS.map((turno) => {
                        const hasMediodiaOption =
                          turno.index === 0 &&
                          (interactiveAssignments.some((a) => a.option.mediodiaDays.length > 0) ||
                            results.some((r) =>
                              r.solutions.some((s) =>
                                s.assignments.some((a) => a.option.mediodiaDays.length > 0)
                              )
                            ));

                        return (
                          <React.Fragment key={turno.index}>
                            <tr>
                              <td className="horarios-row-label">
                                <span className="horarios-turno-name">{turno.label}</span>
                              </td>
                              {DAYS_SHORT.map((_, dayIdx) => {
                                const isSatNight = dayIdx === 5 && turno.index === 2;
                                const isActive =
                                  activeCell?.day === dayIdx && activeCell?.turno === turno.index;
                                const cellPref = !isSatNight ? availability[dayIdx]?.[turno.index] : undefined;
                                const prefClass =
                                  cellPref === 'yellow'
                                    ? 'pref-yellow'
                                    : cellPref === 'gray'
                                      ? 'pref-red'
                                      : '';
                                const entries = interactiveAssignments.filter((a) =>
                                  a.option.slots.some((s) => s.day === dayIdx && s.turno === turno.index)
                                );
                                return (
                                  <td
                                    key={`int-${dayIdx}-${turno.index}`}
                                    onClick={() => {
                                      if (isSatNight) return;
                                      setActiveCell(isActive ? null : { day: dayIdx, turno: turno.index });
                                    }}
                                    className={`horarios-result-cell horarios-interactive-cell ${prefClass} ${isSatNight ? 'off' : ''
                                      } ${isActive ? 'active-cell' : ''}`}
                                  >
                                    {entries.map((entry) => {
                                      const slot = entry.option.slots.find(
                                        (s) => s.day === dayIdx && s.turno === turno.index
                                      );
                                      return (
                                        <div
                                          key={entry.subjectId}
                                          className={`horarios-placed-subject ${slot?.isYellow ? 'yellow-tile' : 'green-tile'
                                            }`}
                                        >
                                          <span className="horarios-placed-name">
                                            {entry.subjectNombre}
                                          </span>
                                          <span className="horarios-placed-meta">
                                            Com. {entry.option.codes.join(' / ')}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </td>
                                );
                              })}
                            </tr>
                            {hasMediodiaOption && (
                              <tr key="mediodia-row">
                                <td className="horarios-row-label">
                                  <span className="horarios-turno-name">12 a 14</span>
                                </td>
                                {DAYS_SHORT.map((_, dayIdx) => {
                                  const isActive =
                                    activeCell?.day === dayIdx && activeCell?.turno === -1;
                                  const entries = interactiveAssignments.filter((a) =>
                                    a.option.mediodiaDays.some((m) => m.day === dayIdx)
                                  );
                                  return (
                                    <td
                                      key={`int-${dayIdx}-mediodia`}
                                      onClick={() =>
                                        setActiveCell(isActive ? null : { day: dayIdx, turno: -1 })
                                      }
                                      className={`horarios-result-cell horarios-interactive-cell ${isActive ? 'active-cell' : ''}`}
                                    >
                                      {entries.map((entry) => {
                                        const mSlot = entry.option.mediodiaDays.find((m) => m.day === dayIdx);
                                        return (
                                          <div
                                            key={entry.subjectId}
                                            className={`horarios-placed-subject ${mSlot?.isYellow ? 'yellow-tile' : 'green-tile'
                                              }`}
                                          >
                                            <span className="horarios-placed-name">
                                              {entry.subjectNombre}
                                            </span>
                                            <span className="horarios-placed-meta">
                                              Com. {entry.option.codes.join(' / ')}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </td>
                                  );
                                })}
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {activeCell && (
                  <div className="horarios-cell-picker">
                    <div className="horarios-cell-picker-header">
                      <span>
                        Materias disponibles para {DAYS[activeCell.day]}{' '}
                        {activeCell.turno === -1 ? '12 a 14' : TURNOS[activeCell.turno].label}
                      </span>
                      <button
                        type="button"
                        className="horarios-action-btn"
                        onClick={() => setActiveCell(null)}
                      >
                        Cerrar
                      </button>
                    </div>
                    <div className="horarios-cell-picker-list">
                      {(() => {
                        const isMediodia = activeCell.turno === -1;
                        const cellMask = isMediodia
                          ? 1 << activeCell.day
                          : 1 << (activeCell.day * 3 + activeCell.turno);
                        const allGreenAvail: AvailabilityGrid = Array.from({ length: 6 }, () => [
                          'green',
                          'green',
                          'green',
                        ]);
                        const candidates: {
                          subjectId: number;
                          subjectNombre: string;
                          option: GroupedComisionOption;
                          isInCell: boolean;
                        }[] = [];

                        unlockedSubjects
                          .filter((s) => selectedIds.has(s.id) && !s.noOfertada)
                          .forEach((s) => {
                            const opts = buildOptionsForSubject(
                              { id: s.id, nombre: s.nombre, comisiones: s.comisiones },
                              allGreenAvail
                            );
                            const matchingOpt = opts.find((o) =>
                              isMediodia
                                ? (o.mediodiaMask & cellMask) !== 0
                                : (o.slotMask & cellMask) !== 0
                            );
                            if (matchingOpt) {
                              const currentForSubj = interactiveAssignments.find(
                                (a) => a.subjectId === s.id
                              );
                              const isInCell = Boolean(
                                currentForSubj &&
                                (isMediodia
                                  ? (currentForSubj.option.mediodiaMask & cellMask) !== 0
                                  : (currentForSubj.option.slotMask & cellMask) !== 0)
                              );
                              candidates.push({
                                subjectId: s.id,
                                subjectNombre: s.nombre,
                                option: matchingOpt,
                                isInCell,
                              });
                            }
                          });

                        if (candidates.length === 0) {
                          return (
                            <span className="horarios-subtitle">
                              Ninguna de tus materias seleccionadas tiene comisión disponible en este
                              bloque.
                            </span>
                          );
                        }

                        return candidates.map((cand) => (
                          <button
                            key={cand.subjectId}
                            type="button"
                            className={`horarios-picker-option ${cand.isInCell ? 'in-cell' : ''}`}
                            onClick={() => {
                              setInteractiveAssignments((prev) => {
                                // Remove this subject if already placed anywhere
                                const withoutSubject = prev.filter(
                                  (a) => a.subjectId !== cand.subjectId
                                );
                                if (cand.isInCell) {
                                  return withoutSubject;
                                }
                                // Remove any colliding subject in the target slots/mediodia
                                const withoutCollisions = withoutSubject.filter(
                                  (a) =>
                                    (a.option.slotMask & cand.option.slotMask) === 0 &&
                                    (a.option.mediodiaMask & cand.option.mediodiaMask) === 0
                                );
                                return [
                                  ...withoutCollisions,
                                  {
                                    subjectId: cand.subjectId,
                                    subjectNombre: cand.subjectNombre,
                                    option: cand.option,
                                  },
                                ];
                              });
                            }}
                          >
                            <span>{cand.subjectNombre}</span>
                            <span style={{ opacity: 0.75 }}>
                              (Com. {cand.option.codes.join(' / ')})
                            </span>
                            {cand.isInCell && <span>✓</span>}
                          </button>
                        ));
                      })()}
                    </div>
                  </div>
                )}
              </div>

              <div className="horarios-results-header" style={{ marginTop: '8px' }}>
                <div>
                  <h4 className="horarios-title">Todas las opciones</h4>
                  <p className="horarios-subtitle">
                    Combinaciones automáticas encontradas según tu disponibilidad (independientes de la
                    tabla interactiva de arriba).
                  </p>
                </div>
              </div>

              {results.map((group) => {
                const isCollapsed = Boolean(collapsedGroups[group.subjectCount]);
                const visibleLimit = visibleCountByGroup[group.subjectCount] ?? SOLUTIONS_PAGE_SIZE;
                const visibleSolutions = group.solutions.slice(0, visibleLimit);

                return (
                  <div key={group.subjectCount} className="glass-card horarios-group-card">
                    <button
                      type="button"
                      className="horarios-group-toggle"
                      onClick={() => toggleGroupCollapsed(group.subjectCount)}
                    >
                      <div className="horarios-group-toggle-left">
                        <span className="horarios-chevron">{isCollapsed ? '▶' : '▼'}</span>
                        <span className="horarios-group-title">
                          {group.subjectCount}{' '}
                          {group.subjectCount === 1 ? 'materia' : 'materias'}
                        </span>
                        <span className="horarios-group-count">
                          {group.solutions.length}{' '}
                          {group.solutions.length === 1 ? 'opción' : 'opciones'}
                        </span>
                        {group.hasAllGreen && (
                          <span className="horarios-all-green-badge">
                            100% horarios preferidos
                          </span>
                        )}
                      </div>
                      <span className="horarios-group-hint">
                        {isCollapsed ? 'Mostrar' : 'Colapsar'}
                      </span>
                    </button>

                    {!isCollapsed && (
                      <div className="horarios-solutions-list">
                        {visibleSolutions.map((solution, idx) => {
                          const solKey = `${group.subjectCount}-${idx}`;

                          // Build 6x3 cell lookup
                          const gridCells: Record<
                            string,
                            { subjectNombre: string; subjectId: number; codes: string[]; isYellow: boolean }[]
                          > = {};
                          const mediodiaItems: {
                            subjectNombre: string;
                            subjectId: number;
                            codes: string[];
                            label: string;
                            isYellow: boolean;
                          }[] = [];
                          const asyncItems: {
                            subjectNombre: string;
                            subjectId: number;
                            codes: string[];
                          }[] = [];

                          solution.assignments.forEach((a) => {
                            if (a.option.isAsync) {
                              asyncItems.push({
                                subjectNombre: a.subjectNombre,
                                subjectId: a.subjectId,
                                codes: a.option.codes,
                              });
                              return;
                            }
                            if (a.option.mediodiaDays.length > 0) {
                              mediodiaItems.push({
                                subjectNombre: a.subjectNombre,
                                subjectId: a.subjectId,
                                codes: a.option.codes,
                                label: a.option.humanLabel,
                                isYellow: a.option.mediodiaDays.some((m) => m.isYellow),
                              });
                            }
                            a.option.slots.forEach((s) => {
                              const cellKey = `${s.day}-${s.turno}`;
                              (gridCells[cellKey] ??= []).push({
                                subjectNombre: a.subjectNombre,
                                subjectId: a.subjectId,
                                codes: a.option.codes,
                                isYellow: s.isYellow,
                              });
                            });
                          });

                          return (
                            <div key={solKey} className="horarios-solution-card">
                              <div className="horarios-solution-header">
                                <div className="horarios-solution-badges">
                                  <span className="horarios-sol-num">Opción #{idx + 1}</span>
                                  <span className="horarios-sol-stat green">
                                    {solution.greenCount}{' '}
                                    {solution.greenCount === 1 ? 'bloque verde' : 'bloques verdes'}
                                  </span>
                                  {solution.yellowCount > 0 && (
                                    <span className="horarios-sol-stat yellow">
                                      {solution.yellowCount}{' '}
                                      {solution.yellowCount === 1
                                        ? 'bloque amarillo'
                                        : 'bloques amarillos'}
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  className="horarios-action-btn horarios-copy-btn"
                                  onClick={() => handleCopySolution(solution, solKey)}
                                >
                                  {copiedKey === solKey ? '¡Copiado!' : 'Copiar'}
                                </button>
                              </div>

                              <div className="horarios-grid-wrapper">
                                <table className="horarios-result-table">
                                  <thead>
                                    <tr>
                                      <th className="horarios-corner-cell">Turno</th>
                                      {DAYS_SHORT.map((d) => (
                                        <th key={d}>{d}</th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {TURNOS.map((turno) => (
                                      <React.Fragment key={turno.index}>
                                        <tr>
                                          <td className="horarios-row-label">
                                            <span className="horarios-turno-name">{turno.label}</span>
                                          </td>
                                          {DAYS_SHORT.map((_, dayIdx) => {
                                            const isSatNight = dayIdx === 5 && turno.index === 2;
                                            const entries = gridCells[`${dayIdx}-${turno.index}`] ?? [];
                                            return (
                                              <td
                                                key={`${dayIdx}-${turno.index}`}
                                                className={`horarios-result-cell ${isSatNight ? 'off' : ''
                                                  }`}
                                              >
                                                {entries.map((entry) => (
                                                  <div
                                                    key={entry.subjectId}
                                                    className={`horarios-placed-subject ${entry.isYellow ? 'yellow-tile' : 'green-tile'
                                                      }`}
                                                  >
                                                    <span className="horarios-placed-name">
                                                      {entry.subjectNombre}
                                                    </span>
                                                    <span className="horarios-placed-meta">
                                                      Com. {entry.codes.join(' / ')}
                                                    </span>
                                                  </div>
                                                ))}
                                              </td>
                                            );
                                          })}
                                        </tr>
                                        {turno.index === 0 && mediodiaItems.length > 0 && (
                                          <tr key="sol-mediodia">
                                            <td className="horarios-row-label">
                                              <span className="horarios-turno-name">12 a 14</span>
                                            </td>
                                            {DAYS_SHORT.map((_, dayIdx) => {
                                              const entries = solution.assignments.filter((a) =>
                                                a.option.mediodiaDays.some((m) => m.day === dayIdx)
                                              );
                                              return (
                                                <td
                                                  key={`${dayIdx}-mediodia`}
                                                  className="horarios-result-cell"
                                                >
                                                  {entries.map((entry) => {
                                                    const mSlot = entry.option.mediodiaDays.find(
                                                      (m) => m.day === dayIdx
                                                    );
                                                    return (
                                                      <div
                                                        key={entry.subjectId}
                                                        className={`horarios-placed-subject ${mSlot?.isYellow ? 'yellow-tile' : 'green-tile'
                                                          }`}
                                                      >
                                                        <span className="horarios-placed-name">
                                                          {entry.subjectNombre}
                                                        </span>
                                                        <span className="horarios-placed-meta">
                                                          Com. {entry.option.codes.join(' / ')}
                                                        </span>
                                                      </div>
                                                    );
                                                  })}
                                                </td>
                                              );
                                            })}
                                          </tr>
                                        )}
                                      </React.Fragment>
                                    ))}
                                  </tbody>
                                </table>
                              </div>

                              {asyncItems.length > 0 && (
                                <div className="horarios-extra-rows">
                                  {asyncItems.length > 0 && (
                                    <div className="horarios-extra-row">
                                      <span className="horarios-extra-label">Asincrónica:</span>
                                      <div className="horarios-extra-chips">
                                        {asyncItems.map((a) => (
                                          <span
                                            key={a.subjectId}
                                            className="horarios-placed-subject inline green-tile"
                                          >
                                            <strong>{a.subjectNombre}</strong> (Com.{' '}
                                            {a.codes.join(' / ')})
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {group.solutions.length > visibleLimit && (
                          <button
                            type="button"
                            className="horarios-action-btn horarios-show-more-btn"
                            onClick={() =>
                              setVisibleCountByGroup((prev) => ({
                                ...prev,
                                [group.subjectCount]:
                                  (prev[group.subjectCount] ?? SOLUTIONS_PAGE_SIZE) +
                                  SOLUTIONS_PAGE_SIZE,
                              }))
                            }
                          >
                            Ver más opciones ({group.solutions.length - visibleLimit} restantes)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </section>
      )}
    </div>
  );
}
