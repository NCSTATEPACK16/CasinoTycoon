// Serialization and deserialization codecs for CasinoWorld entities.

import type { CasinoGame } from '../entities/machines/CasinoGame';
import { createMachineOrThrow } from '../entities/machines/factory';
import type { Mess } from '../entities/Mess';
import { Staff } from '../entities/staff/Staff';
import type { MachineJSON, MessJSON, StaffJSON } from './types';

export function serializeMachines(machines: Iterable<CasinoGame>): MachineJSON[] {
  const out: MachineJSON[] = [];
  for (const m of machines) {
    out.push({
      id: m.id,
      defId: m.defId,
      costToPlay: m.costToPlay,
      ...(m.tableMinimum !== null ? { tableMinimum: m.tableMinimum } : {}),
      ...(m.math ? { rules: m.math.toJSON() } : {}),
      reliability: m.reliability,
      lifetimeProfit: m.lifetimeProfit,
      broken: m.broken,
    });
  }
  return out;
}

/** Build every machine BEFORE touching live state so corrupt or unknown defIds
 *  throw while the player's current casino is still intact. */
export function deserializeMachines(items: readonly MachineJSON[]): CasinoGame[] {
  return items.map((m) => {
    const machine = createMachineOrThrow(m.defId, m.id, m.costToPlay);
    // Applied after construction so the ctor's default tier does not stomp a
    // table the player deliberately raised. An unknown tier is rejected by
    // setTableMinimum and the table keeps its default rather than becoming
    // a denomination no UI can represent.
    if (m.tableMinimum !== undefined) machine.setTableMinimum(m.tableMinimum);
    // Rules first, then the saved stake: syncing the stake to the rules
    // would otherwise clamp a deliberately raised one back down.
    if (m.rules !== undefined) machine.setRules(m.rules);
    machine.costToPlay = m.costToPlay;
    machine.reliability = m.reliability;
    machine.lifetimeProfit = m.lifetimeProfit;
    machine.broken = m.broken;
    return machine;
  });
}

export function serializeMesses(messes: Iterable<Mess>): MessJSON[] {
  const out: MessJSON[] = [];
  for (const m of messes) {
    out.push({ id: m.id, kind: m.kind, col: m.col, row: m.row });
  }
  return out;
}

export function serializeStaff(staff: Iterable<Staff>): StaffJSON[] {
  const out: StaffJSON[] = [];
  for (const s of staff) {
    out.push({
      skill: s.skill,
      morale: s.morale,
      fatigue: s.fatigue,
      shift: s.shift,
      awayHours: s.awayHours,
      awayFor: s.awayFor,
      off: s.state === 'off',
      misPays: s.misPays,
      misPaid: s.misPaid,
      id: s.id,
      kind: s.kind,
      col: s.pos.col,
      row: s.pos.row,
    });
  }
  return out;
}

export function deserializeStaff(items: readonly StaffJSON[], staffDepth: boolean): Staff[] {
  return items.map((s) => {
    const member = new Staff(s.id, s.kind, { col: s.col, row: s.row });
    member.skill = s.skill ?? member.skill;
    member.morale = s.morale ?? member.morale;
    member.fatigue = s.fatigue ?? 0;
    member.shift = s.shift ?? member.shift;
    member.awayHours = s.awayHours ?? 0;
    member.awayFor = s.awayFor ?? null;
    member.misPays = s.misPays ?? 0;
    member.misPaid = s.misPaid ?? 0;
    if (s.off) member.state = 'off';
    member.depth = staffDepth;
    return member;
  });
}
