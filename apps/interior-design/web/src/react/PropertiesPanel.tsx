import { useEffect, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { MATERIALS, catalogItem, finishMaterial } from '../catalog/catalog';
import { InteriorController } from '../core/createInteriorApp';
import { ReplicaSession } from '../collab/ReplicaSession';
import { itemById, roomOf } from '../collab/interiorState';
import {
    MAX_HEIGHT,
    MAX_ROOM,
    MIN_HEIGHT,
    MIN_ROOM
} from '../kinds/validation';

interface PropertiesPanelProps {
    replica: ReplicaSession;
    controller: InteriorController | null;
    selectedItemId: string | null;
    version: number;
}

interface NumberFieldProps {
    label: string;
    value: number;
    min: number;
    max: number;
    step: number | 'any';
    onCommit: (value: number) => void;
}

/** Commits on blur/Enter so one typed value is one operation. */
function NumberField({ label, value, min, max, step, onCommit }: NumberFieldProps) {
    const [draft, setDraft] = useState(String(value));

    useEffect(() => {
        setDraft(String(Number(value.toFixed(2))));
    }, [value]);

    const commit = () => {
        const parsed = Number(draft.replace(',', '.'));
        if (!Number.isFinite(parsed)) {
            setDraft(String(value));
            return;
        }
        const clamped = Math.min(max, Math.max(min, parsed));
        setDraft(String(Number(clamped.toFixed(2))));
        if (Math.abs(clamped - value) > 1e-6) {
            onCommit(clamped);
        }
    };

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') {
            event.currentTarget.blur();
        }
    };

    return (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, color: '#a9a9b8' }}>
            {label}
            <input
                type="number"
                min={min}
                max={max}
                step={step}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={commit}
                onKeyDown={onKeyDown}
                style={{ width: '100%' }}
            />
        </label>
    );
}

const sectionStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 10 };
const rowStyle: CSSProperties = { display: 'flex', gap: 6, alignItems: 'center' };
const labelStyle: CSSProperties = { fontSize: 11, color: '#a9a9b8' };

export function PropertiesPanel({ replica, controller, selectedItemId, version }: PropertiesPanelProps) {
    const item = itemById(replica.state, selectedItemId);
    const room = roomOf(replica.state);
    const catalog = item ? catalogItem(item.catalogId) : undefined;

    // `version` changes on every replica change, which re-renders the panel from state.
    void version;

    return (
        <section style={sectionStyle}>
            <h2 style={{ fontSize: 14, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#c9c9d4' }}>Propriedades</h2>

            {!item && (
                <p style={{ margin: 0, fontSize: 12, color: '#9a9aa6' }}>
                    Selecione um móvel na planta 2D ou na vista 3D.
                </p>
            )}

            {item && (
                <div style={{ ...sectionStyle, padding: 10, background: '#25252d', borderRadius: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                        <strong style={{ fontSize: 14 }}>{catalog?.name ?? item.catalogId}</strong>
                        <span style={{ fontSize: 10, color: '#8a8a98' }}>{item.id}</span>
                    </div>

                    <div style={labelStyle}>Posição (m)</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                        <NumberField
                            label="X"
                            value={item.transform.position[0]}
                            min={-room.width / 2}
                            max={room.width / 2}
                            step="any"
                            onCommit={(value) => controller?.moveItem(item.id, [value, item.transform.position[1], item.transform.position[2]])}
                        />
                        <NumberField
                            label="Y"
                            value={item.transform.position[1]}
                            min={0}
                            max={room.height}
                            step="any"
                            onCommit={(value) => controller?.moveItem(item.id, [item.transform.position[0], value, item.transform.position[2]])}
                        />
                        <NumberField
                            label="Z"
                            value={item.transform.position[2]}
                            min={-room.depth / 2}
                            max={room.depth / 2}
                            step="any"
                            onCommit={(value) => controller?.moveItem(item.id, [item.transform.position[0], item.transform.position[1], value])}
                        />
                    </div>

                    <div style={labelStyle}>Rotação em Y</div>
                    <div style={rowStyle}>
                        <button disabled={!controller} onClick={() => controller?.rotateItem(item.id, -Math.PI / 2)}>⟲ −90°</button>
                        <span style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>
                            {`${Math.round((item.transform.rotation[1] * 180) / Math.PI)}°`}
                        </span>
                        <button disabled={!controller} onClick={() => controller?.rotateItem(item.id, Math.PI / 2)}>+90° ⟳</button>
                    </div>

                    <div style={labelStyle}>Escala</div>
                    <div style={rowStyle}>
                        <button disabled={!controller} onClick={() => controller?.scaleItem(item.id, 0.9)}>−</button>
                        <span style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>
                            {`${item.transform.scale[0].toFixed(2)} × ${item.transform.scale[2].toFixed(2)}`}
                        </span>
                        <button disabled={!controller} onClick={() => controller?.scaleItem(item.id, 1.1)}>+</button>
                    </div>

                    <div style={labelStyle}>Acabamento</div>
                    <div style={rowStyle}>
                        <select
                            value={item.finish.materialId}
                            disabled={!controller}
                            onChange={(event) => {
                                const material = finishMaterial(event.target.value);
                                controller?.setFinish(item.id, {
                                    color: material?.suggestedColor ?? item.finish.color,
                                    materialId: event.target.value
                                });
                            }}
                            style={{ flex: 1, minWidth: 0 }}
                        >
                            {MATERIALS.map((material) => (
                                <option key={material.id} value={material.id}>{material.name}</option>
                            ))}
                        </select>
                        <input
                            type="color"
                            value={item.finish.color}
                            disabled={!controller}
                            title="Cor do móvel"
                            onChange={(event) => controller?.setFinish(item.id, {
                                color: event.target.value.toLowerCase(),
                                materialId: item.finish.materialId
                            })}
                        />
                    </div>

                    <button
                        disabled={!controller}
                        onClick={() => controller?.removeItem(item.id)}
                        style={{ background: '#5a2b2b', borderColor: '#8a3a3a' }}
                    >
                        Excluir móvel
                    </button>
                </div>
            )}

            <div style={{ ...sectionStyle, padding: 10, background: '#25252d', borderRadius: 8 }}>
                <strong style={{ fontSize: 13 }}>Sala</strong>
                <p style={{ margin: 0, fontSize: 11, color: '#9a9aa6' }}>
                    Qualquer participante pode redimensionar a sala.
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    <NumberField
                        label="Largura"
                        value={room.width}
                        min={MIN_ROOM}
                        max={MAX_ROOM}
                        step={0.1}
                        onCommit={(value) => controller?.setRoom({ ...room, width: value })}
                    />
                    <NumberField
                        label="Profundidade"
                        value={room.depth}
                        min={MIN_ROOM}
                        max={MAX_ROOM}
                        step={0.1}
                        onCommit={(value) => controller?.setRoom({ ...room, depth: value })}
                    />
                    <NumberField
                        label="Altura"
                        value={room.height}
                        min={MIN_HEIGHT}
                        max={MAX_HEIGHT}
                        step={0.05}
                        onCommit={(value) => controller?.setRoom({ ...room, height: value })}
                    />
                </div>

                <div style={rowStyle}>
                    <label style={{ ...labelStyle, flex: 1, display: 'flex', alignItems: 'center', gap: 6 }}>
                        Parede
                        <input
                            type="color"
                            value={room.wallColor}
                            disabled={!controller}
                            onChange={(event) => controller?.setRoom({ ...room, wallColor: event.target.value.toLowerCase() })}
                        />
                    </label>
                    <label style={{ ...labelStyle, flex: 1, display: 'flex', alignItems: 'center', gap: 6 }}>
                        Piso
                        <input
                            type="color"
                            value={room.floorColor}
                            disabled={!controller}
                            onChange={(event) => controller?.setRoom({ ...room, floorColor: event.target.value.toLowerCase() })}
                        />
                    </label>
                </div>

                <label style={{ ...labelStyle, display: 'flex', flexDirection: 'column', gap: 3 }}>
                    Material do piso
                    <select
                        value={room.floorMaterialId}
                        disabled={!controller}
                        onChange={(event) => controller?.setRoom({ ...room, floorMaterialId: event.target.value })}
                    >
                        {MATERIALS.map((material) => (
                            <option key={material.id} value={material.id}>{material.name}</option>
                        ))}
                    </select>
                </label>
            </div>
        </section>
    );
}
