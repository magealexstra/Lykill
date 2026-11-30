/**
 * The check of a part folder's `part` block (`src/data/peripheralCatalog.part.ts`), made when the catalog is built. A
 * folder with no block is an entry and nothing more. A FOLDER THAT IS NOT WHOLE IS LEFT OUT: a block that lacks a field
 * its kind and its `attach` need, or names a value the schema does not (each variant read as a part of its own), makes
 * an entry with no part, and the reason, naming the folder and the field, is carried for the build's print and the
 * app's log (`readPart`); nothing else stops loading. Across folders the agreement of one kind on its names and the
 * uniqueness of every id fail the build, naming both folders; so does a box clearance or a cut rounding that is declared and
 * is not a whole figure. A part that carries a box and declares no clearance, and a part whose cut a cutter makes and
 * declares no rounding for it, is kept and drawn: the gap is named for the app's log at start (`partFiguresMissing`,
 * `checkBoxClearance`, `checkCutRounding`) and the box or the cut that reads the figure names it missing. Nothing is
 * defaulted. A `thumb` naming a file the folder
 * does not hold costs only the image: the part stays whole with no `thumb`, and the missing file, naming the folder, is
 * carried for the build's print and the app's log (`readPart`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import fs from 'fs';
import path from 'path';
import { PART_WALLS, bandCutCornerOf, resolvedPartsOf, type PartDeclaration, type ResolvedPart } from '../src/data/peripheralCatalog.part';
import type { PeripheralCatalogEntry } from '../src/data/peripheralCatalog';
import { SCREW_HARDWARE_SPECS } from '../src/data/hardwareCatalog';
import type { StandoffScrewSize } from '../src/types/keyboardTypes.fastenerMode';
import { NAMEABLE_CATEGORIES, categoriesOfPart, catalogCategoriesOf } from '../src/data/partCatalog.categories';

const ATTACH = ['wall', 'floor', 'plate', 'screw', 'free', 'none'];
/** The attach values of a part with a mount in the case: it names its landing wall, and may be a heat insert's. */
const CASE_ATTACH = ['wall', 'floor', 'plate'];
const WALL_MODEL_FRAMES = ['board', 'mount'];
const FACE_ENDS = ['lowZ', 'highZ'];
const SECOND_FACE_ENDS = ['lowX', 'highX'];
const SHAPES = ['rect', 'round'];
const CONNECTIVITY = ['wired', 'wireless'];
const HALF_LINKS = ['usb'];
const CAP_KINDS = ['keycap', 'knob', 'none'];
const HOUSING_BOTTOM_FEATURES = ['centre-column', 'lowest-underside-plane'];
const LED_SIDES = ['north', 'south'];
const FACED = ['single', 'double'];
const MOUNTING_RULES = ['topFaceDown', 'bandTop', 'bottomUp', 'bandDepthBoss', 'plateThickness'];
/** How near a fit's faces must come to its seat, mm. */
const FACES_AGREE_MM = 0.005;
/** The heights and depths of a key part's stack (`PartKeyDeclaration.datums`). */
const KEY_DATUMS = [
  'plateToPcbGapMm', 'clearanceAirGapMm', 'pcbLiftMm', 'upperHousingAbovePlateMm', 'stemAtRestAbovePlateMm',
  'keycapDatumAbovePlateMm', 'totalHeightAbovePcbMm', 'handwireSocketTopMm', 'pcbSocketTopMm',
] as const;
/** The numbers of a band row besides `solids`. */
const BAND_NUMBERS = [
  'widthXMm', 'lengthYMm', 'centreXMm', 'centreYMm', 'bandBottomZMm', 'bandTopZMm', 'heightMm', 'datumShiftMm', 'aboveMm', 'belowMm',
] as const;
/** The key socket facts every folder of one variant agrees on (a variant spans several folders for several standards). */
const VARIANT_SHARED = ['label', 'sublabel', 'pcbOnly', 'handWiredOnly', 'seatAboveMm', 'minBoardPitchMm'] as const;

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isNumbers = (v: unknown, n: number): v is number[] => Array.isArray(v) && v.length === n && v.every(isNum);
const AXES = ['x', 'y', 'z'];

/** Reads and checks one folder's `part` block. */
class PartCheck {
  /** One line for each `thumb` that names a file the folder does not hold; that `thumb` is taken off the block. */
  readonly thumbsMissing: string[] = [];

  constructor(private readonly dir: string, private readonly relPath: string) {}

  private fail(at: string, why: string): never {
    throw new Error(`${this.relPath}/dimensions.json: ${at} ${why}`);
  }

  private text(o: Obj, key: string, at: string): void {
    if (!isText(o[key])) this.fail(`${at}.${key}`, 'must be a non-empty text');
  }

  /** `at.key` is a number: any, or (`positive`) above 0, or (`nonNegative`) not below 0. */
  private num(o: Obj, key: string, at: string, range: 'any' | 'positive' | 'nonNegative'): void {
    const v = o[key];
    const whole = isNum(v) && (range === 'any' || (range === 'positive' ? v > 0 : v >= 0));
    if (!whole) this.fail(`${at}.${key}`, range === 'any' ? 'must be a number' : `must be a number ${range === 'positive' ? 'above' : 'not below'} 0`);
  }

  private oneOf(o: Obj, key: string, at: string, allowed: readonly string[]): void {
    const v = o[key];
    if (typeof v !== 'string' || !allowed.includes(v)) this.fail(`${at}.${key}`, `must be one of ${allowed.join(', ')}`);
  }

  /** `at.key` names a file that is in the folder. */
  private file(o: Obj, key: string, at: string): void {
    const v = o[key];
    if (!isText(v)) this.fail(`${at}.${key}`, 'must be the name of a file in the folder');
    if (!fs.existsSync(path.join(this.dir, v))) this.fail(`${at}.${key}`, `names ${v}, which the folder does not hold`);
  }

  /** Where `o.thumb` names a file the folder does not hold, takes it off `o` and notes it; any other `thumb` is left to `option`. */
  private dropMissingThumb(o: Obj, at: string): void {
    const v = o.thumb;
    if (!isText(v) || fs.existsSync(path.join(this.dir, v))) return;
    this.thumbsMissing.push(`${this.relPath}/dimensions.json: ${at}.thumb names ${v}, which the folder does not hold`);
    delete o.thumb;
  }

  private pair(v: unknown, at: string, positive: boolean): void {
    if (!isNumbers(v, 2) || (positive && v.some((n) => n <= 0))) this.fail(at, `must be two ${positive ? 'positive ' : ''}numbers`);
  }

  private box(o: Obj, key: string, at: string): void {
    const b = o[key];
    const here = `${at}.${key}`;
    const min = isObj(b) ? b.min : undefined;
    const max = isObj(b) ? b.max : undefined;
    if (!isNumbers(min, 3) || !isNumbers(max, 3)) this.fail(here, 'must be a box: min and max, each three numbers');
    if (min.some((n, i) => n > max[i])) this.fail(here, 'has a min above its max');
  }

  private opening(v: unknown, at: string): void {
    if (!isObj(v)) this.fail(at, 'must be an object');
    this.text(v, 'name', at);
    this.oneOf(v, 'shape', at, SHAPES);
    this.pair(v.sizeMm, `${at}.sizeMm`, true);
    this.pair(v.centreMm, `${at}.centreMm`, false);
    this.text(v, 'frame', at);
  }

  /** The band at the end face: its width, height and depth above 0, its centre on the face, the face's z. */
  private band(v: unknown, at: string): void {
    if (!isObj(v)) this.fail(at, 'must be an object: widthMm, heightMm, depthMm, centreMm and faceZMm');
    this.num(v, 'widthMm', at, 'positive');
    this.num(v, 'heightMm', at, 'positive');
    this.num(v, 'depthMm', at, 'positive');
    this.pair(v.centreMm, `${at}.centreMm`, false);
    this.num(v, 'faceZMm', at, 'any');
    if (v.cornerMm !== undefined) this.num(v, 'cornerMm', at, 'nonNegative');
  }

  /** A mount's second face: its name, an x end of the mount's box with its face on that end, its band (width, height and
   * depth above 0, its centre on the face) and its openings. */
  private secondFace(v: unknown, at: string, box: unknown): void {
    if (!isObj(v)) this.fail(at, 'must be an object: name, faceEnd, band and openings');
    this.text(v, 'name', at);
    this.oneOf(v, 'faceEnd', at, SECOND_FACE_ENDS);
    const band = v.band;
    const here = `${at}.band`;
    if (!isObj(band)) this.fail(here, 'must be an object: widthMm, heightMm, depthMm, centreMm and faceXMm');
    this.num(band, 'widthMm', here, 'positive');
    this.num(band, 'heightMm', here, 'positive');
    this.num(band, 'depthMm', here, 'positive');
    this.pair(band.centreMm, `${here}.centreMm`, false);
    this.num(band, 'faceXMm', here, 'any');
    const end = isObj(box) ? (v.faceEnd === 'lowX' ? box.min : box.max) : undefined;
    if (isNumbers(end, 3) && Math.abs(end[0] - (band.faceXMm as number)) > FACES_AGREE_MM) {
      this.fail(`${here}.faceXMm`, `must be the box's ${v.faceEnd === 'lowX' ? 'low' : 'high'} x end, ${end[0]}`);
    }
    if (!Array.isArray(v.openings)) this.fail(`${at}.openings`, 'must be a list (empty where the face has none)');
    v.openings.forEach((o, i) => this.opening(o, `${at}.openings[${i}]`));
  }

  /** One arm root: its name, an axis normal, its centre, its two sides above 0 along two of x, y and z. */
  private arm(v: unknown, at: string): void {
    if (!isObj(v)) this.fail(at, 'must be an object');
    this.text(v, 'name', at);
    if (!isNumbers(v.normal, 3) || v.normal.filter((n) => n !== 0).length !== 1 || !v.normal.every((n) => n === 0 || Math.abs(n) === 1)) {
      this.fail(`${at}.normal`, 'must be an axis: three numbers, one of them 1 or -1 and the others 0');
    }
    if (!isNumbers(v.centreMm, 3)) this.fail(`${at}.centreMm`, 'must be three numbers');
    this.pair(v.rectMm, `${at}.rectMm`, true);
    const axes = v.rectAxes;
    if (!Array.isArray(axes) || axes.length !== 2 || !axes.every((a) => typeof a === 'string' && AXES.includes(a)) || axes[0] === axes[1]) {
      this.fail(`${at}.rectAxes`, 'must be two of x, y and z');
    }
  }

  /** The seat faces: the part's face in its model's frame and the socket's in its own, two numbers. */
  private seatFaces(v: unknown, at: string): void {
    if (!isObj(v)) this.fail(at, 'must be an object: partZMm and socketZMm');
    this.num(v, 'partZMm', at, 'any');
    this.num(v, 'socketZMm', at, 'any');
  }

  /** THE FLAG (`PartMounting`): its rule; a limit above 0 on `topFaceDown` alone. */
  private mounting(v: unknown, at: string): void {
    if (!isObj(v)) this.fail(at, `must be an object: rule (one of ${MOUNTING_RULES.join(', ')})`);
    this.oneOf(v, 'rule', at, MOUNTING_RULES);
    if (v.limitMm !== undefined) {
      if (v.rule !== 'topFaceDown') this.fail(`${at}.limitMm`, 'is for rule topFaceDown only');
      this.num(v, 'limitMm', at, 'positive');
    }
    if (v.note !== undefined && !isText(v.note)) this.fail(`${at}.note`, 'must be a non-empty text');
  }

  private mount(m: unknown, at: string): void {
    if (!isObj(m)) this.fail(at, 'must be an object');
    this.file(m, 'file', at);
    if (m.cap !== undefined) this.file(m, 'cap', at);
    this.box(m, 'boxMm', at);
    this.num(m, 'boardSeatYMm', at, 'any');
    if (m.boardSeatXMm !== undefined) this.num(m, 'boardSeatXMm', at, 'any');
    if (m.boardSeatZMm !== undefined) this.num(m, 'boardSeatZMm', at, 'any');
    this.oneOf(m, 'faceEnd', at, FACE_ENDS);
    this.box(m, 'bodyBoxMm', at);
    this.band(m.band, `${at}.band`);
    if (!Array.isArray(m.arms)) this.fail(`${at}.arms`, 'must be a list of arm roots (empty where the mount has none)');
    m.arms.forEach((a, i) => this.arm(a, `${at}.arms[${i}]`));
    if (m.openings !== undefined) {
      if (!Array.isArray(m.openings)) this.fail(`${at}.openings`, 'must be a list');
      m.openings.forEach((o, i) => this.opening(o, `${at}.openings[${i}]`));
    }
    if (m.faceName !== undefined) this.text(m, 'faceName', at);
    if (m.secondFace !== undefined) this.secondFace(m.secondFace, `${at}.secondFace`, m.boxMm);
    // A mount set into its wall and merged cuts nothing: it has no opening and no second face to cut for.
    if (m.embedMm !== undefined) {
      this.num(m, 'embedMm', at, 'nonNegative');
      if (Array.isArray(m.openings) && m.openings.length > 0) this.fail(`${at}.openings`, 'must be empty on a mount set into its wall (embedMm): it cuts no opening');
      if (m.secondFace !== undefined) this.fail(`${at}.secondFace`, 'cannot be set on a mount set into its wall (embedMm): it cuts no face');
    }
  }

  private mcu(m: unknown, at: string): void {
    if (!isObj(m)) this.fail(at, 'must be an object');
    this.text(m, 'architecture', at);
    this.oneOf(m, 'connectivity', at, CONNECTIVITY);
    if (m.halfLink !== undefined) {
      this.oneOf(m, 'halfLink', at, HALF_LINKS);
      if (m.connectivity === 'wireless') this.fail(`${at}.halfLink`, 'cannot be set on a wireless controller: it needs no link between the halves');
    }
    if (!Number.isInteger(m.pinCount) || (m.pinCount as number) < 1) this.fail(`${at}.pinCount`, 'must be a whole number of at least 1');
    this.num(m, 'headerStandoffMm', at, 'nonNegative');
    if (!Array.isArray(m.footprintNames) || !m.footprintNames.every(isText)) this.fail(`${at}.footprintNames`, 'must be a list of names (empty where none)');
    if (m.boardMm !== undefined) this.pair(m.boardMm, `${at}.boardMm`, true);
    if (m.boardHeightMm !== undefined) this.num(m, 'boardHeightMm', at, 'positive');
  }

  private bool(o: Obj, key: string, at: string): void {
    if (typeof o[key] !== 'boolean') this.fail(`${at}.${key}`, 'must be true or false');
  }

  /** One row of a socket's band, as `npm run sockets:measure -- --bands` writes it. */
  private bandRow(row: unknown, at: string): void {
    if (!isObj(row)) this.fail(at, 'must be an object');
    this.text(row, 'path', at);
    this.text(row, 'sha256', at);
    this.text(row, 'measured', at);
    for (const key of BAND_NUMBERS) this.num(row, key, at, 'any');
    this.num(row, 'solids', at, 'positive');
  }

  /** The models a key socket mounts: exactly one of the part's `model` and `ledSides`. */
  private socketModels(s: Obj, model: unknown, at: string): void {
    const ways = [model !== '', s.ledSides !== undefined].filter(Boolean).length;
    if (ways !== 1) this.fail(`${at}`, "must name its models in exactly one way: the part's model or socket.ledSides");
    if (s.ledSides !== undefined) {
      if (!isObj(s.ledSides)) this.fail(`${at}.ledSides`, 'must be an object with north and south');
      this.file(s.ledSides, 'north', `${at}.ledSides`);
      this.file(s.ledSides, 'south', `${at}.ledSides`);
    }
  }

  private socket(s: unknown, o: Obj, at: string): void {
    if (!isObj(s)) this.fail(at, 'must be an object');
    const keyKind = o.kind === 'keySocket';
    if (!keyKind && o.kind !== 'encoderSocket') this.fail(`${at}`, 'is for kind keySocket or encoderSocket only');
    if (!Array.isArray(s.takes) || !s.takes.every(isText)) this.fail(`${at}.takes`, 'must be a list of standards');
    if (s.takes.length === 0) this.fail(`${at}.takes`, 'must be a non-empty list of standards');
    this.bool(s, 'pcbOnly', at);
    if (!Array.isArray(s.band)) this.fail(`${at}.band`, 'must be a list');
    s.band.forEach((row, i) => this.bandRow(row, `${at}.band[${i}]`));
    if (!keyKind) {
      this.num(s, 'depthBelowPlateTopMm', at, 'positive');
      if (typeof o.model !== 'string' || o.model === '') this.fail(`${at.slice(0, -'.socket'.length)}.model`, 'must be the name of the encoder socket file');
      return;
    }
    this.text(s, 'sublabel', at);
    this.bool(s, 'handWiredOnly', at);
    if (s.handWiredOnly === true && s.pcbOnly === true) this.fail(at, 'cannot be both pcbOnly and handWiredOnly');
    this.num(s, 'clearanceMm', at, 'nonNegative');
    this.num(s, 'modelHeightMm', at, 'positive');
    this.num(s, 'seatAboveMm', at, 'any');
    if (s.minBoardPitchMm !== undefined) this.num(s, 'minBoardPitchMm', at, 'positive');
    this.socketModels(s, o.model, at);
  }

  /** `at.key` is `{ x, y }`, both above 0. */
  private plan(o: Obj, key: string, at: string): void {
    const v = o[key];
    if (!isObj(v)) this.fail(`${at}.${key}`, 'must be an object: x and y');
    this.num(v, 'x', `${at}.${key}`, 'positive');
    this.num(v, 'y', `${at}.${key}`, 'positive');
  }

  /** `at.key` is an object whose every field in `keys` is a number of `range`. */
  private numbers(o: Obj, key: string, at: string, keys: readonly string[], range: 'any' | 'positive' | 'nonNegative'): Obj {
    const v = o[key];
    if (!isObj(v)) this.fail(`${at}.${key}`, `must be an object: ${keys.join(', ')}`);
    for (const k of keys) this.num(v, k, `${at}.${key}`, range);
    return v;
  }

  /** The cap: a keycap with its default profile, a knob, or none. */
  private cap(v: unknown, at: string): void {
    if (!isObj(v)) this.fail(at, `must be an object: kind (one of ${CAP_KINDS.join(', ')})`);
    this.oneOf(v, 'kind', at, CAP_KINDS);
    if (v.kind === 'keycap') this.text(v, 'defaultProfile', at);
    else if (v.defaultProfile !== undefined) this.fail(`${at}.defaultProfile`, 'is for kind keycap only');
  }

  /** The key block of a part in a key's place (kind `keySwitch`): its standard, its model's placement and every measured
   * figure the rules read. */
  private key(k: unknown, o: Obj, at: string): void {
    if (!isObj(k)) this.fail(at, 'must be an object');
    if (o.kind !== 'keySwitch') this.fail(at, 'is for kind keySwitch only');
    this.text(k, 'standard', at);
    if (k.standard !== o.id) this.fail(`${at}.standard`, `must be ${String(o.id)}, the part's id`);
    this.numbers(k, 'placement', at, ['originBelowPlateMm', 'seatLiftMm'], 'any');
    this.plan(k, 'pitchMm', at);
    this.plan(k, 'cutoutMm', at);
    if (k.cutoutMeasured !== undefined) {
      const m = k.cutoutMeasured;
      if (!isObj(m)) this.fail(`${at}.cutoutMeasured`, 'must be an object: path, sha256 and measured');
      for (const field of ['path', 'sha256', 'measured']) this.text(m, field, `${at}.cutoutMeasured`);
    }
    this.plan(k, 'flangeMm', at);
    this.num(k.flangeMm as Obj, 'thickness', `${at}.flangeMm`, 'positive');
    this.plan(k, 'bodyMm', at);
    this.num(k, 'housingBottomBelowPlateMm', at, 'positive');
    this.oneOf(k, 'housingBottomFeature', at, HOUSING_BOTTOM_FEATURES);
    if (k.modelFigures !== undefined) {
      const m = this.numbers(k, 'modelFigures', at, ['housingBottomZMm', 'stemPeakZMm'], 'any');
      this.text(m, 'source', `${at}.modelFigures`);
    }
    this.num(k, 'plateThicknessNominalMm', at, 'positive');
    this.numbers(k, 'datums', at, KEY_DATUMS, 'any');
    this.numbers(k, 'pinsBelowPcbMm', at, ['centre', 'solder'], 'nonNegative');
    this.numbers(k, 'travel', at, ['preMm', 'totalMm'], 'positive');
    if (k.socketCollarMm !== undefined) this.plan(k, 'socketCollarMm', at);
    this.cap(k.cap, `${at}.cap`);
    if (k.pinsForLed !== null) this.oneOf(k, 'pinsForLed', at, LED_SIDES);
    this.bool(k, 'legend', at);
    this.bool(k, 'finger', at);
    if (k.notes !== undefined && (!isObj(k.notes) || !Object.values(k.notes).every(isText))) this.fail(`${at}.notes`, 'must map each field to a text');
  }

  /** The rotary block of a part in a key's place (kind `keyRotary`): the sockets it may take with each seat, the body's
   * underside where read, and the model's bounds. */
  private rotary(r: unknown, o: Obj, at: string): void {
    if (!isObj(r)) this.fail(at, 'must be an object');
    if (o.kind !== 'keyRotary') this.fail(at, 'is for kind keyRotary only');
    if (!Array.isArray(r.fits) || r.fits.length === 0) this.fail(`${at}.fits`, 'must be a non-empty list of sockets, the default first');
    const seen = new Set<string>();
    r.fits.forEach((fit: unknown, i: number) => {
      const here = `${at}.fits[${i}]`;
      if (!isObj(fit)) this.fail(here, 'must be an object: socket and seatAbovePlateTopMm');
      this.text(fit, 'socket', here);
      if (seen.has(fit.socket as string)) this.fail(`${here}.socket`, `names ${String(fit.socket)} twice`);
      seen.add(fit.socket as string);
      this.num(fit, 'seatAbovePlateTopMm', here, 'any');
      if (fit.note !== undefined && !isText(fit.note)) this.fail(`${here}.note`, 'must be a non-empty text');
      // The default fit is the socket the part takes as a part of the board: its faces set that seat.
      this.mounting(fit.mounting, `${here}.mounting`);
      if (fit.centreMm !== undefined && !(Array.isArray(fit.centreMm) && fit.centreMm.length === 2 && fit.centreMm.every((n) => typeof n === 'number' && Number.isFinite(n)))) {
        this.fail(`${here}.centreMm`, 'must be two numbers, x and y in the socket frame, mm');
      }
      if (fit.faces === undefined && i === 0) this.fail(`${here}.faces`, 'is missing (the default fit)');
      if (fit.faces === undefined) return;
      this.seatFaces(fit.faces, `${here}.faces`);
      const { partZMm, socketZMm } = fit.faces as { partZMm: number; socketZMm: number };
      if (Math.abs(socketZMm - partZMm - (fit.seatAbovePlateTopMm as number)) > FACES_AGREE_MM) {
        this.fail(`${here}.faces`, `must agree with seatAbovePlateTopMm: socketZMm less partZMm is ${(socketZMm - partZMm).toFixed(3)}`);
      }
    });
    if (r.bodyUndersideBelowOriginMm !== undefined) this.num(r, 'bodyUndersideBelowOriginMm', at, 'positive');
    this.box(r, 'modelBoundsMm', at);
    if (r.notes !== undefined && (!isObj(r.notes) || !Object.values(r.notes).every(isText))) this.fail(`${at}.notes`, 'must map each field to a text');
  }

  /** The categories: a socket names none; any other part names ids of the list (never the derived one, none twice) and is
   * listed somewhere, by a category it names or the PCB add-ons its `attach` derives. */
  private categories(o: Obj, at: string): void {
    const named = o.categories;
    if (o.socket !== undefined) {
      if (named !== undefined) this.fail(`${at}.categories`, 'cannot be set on a socket, which is never listed');
      return;
    }
    if (!Array.isArray(named) || !named.every((c) => typeof c === 'string' && NAMEABLE_CATEGORIES.includes(c)) || new Set(named).size !== named.length) {
      this.fail(`${at}.categories`, `must be a list of ids of the categories, none twice (${NAMEABLE_CATEGORIES.join(', ')})`);
    }
    if (categoriesOfPart(o as unknown as ResolvedPart).length === 0) this.fail(`${at}.categories`, 'lists the part under no category');
  }

  /** One option, a flat part or a variant laid over its block's shared fields. */
  private option(o: Obj, at: string): void {
    this.text(o, 'id', at);
    this.text(o, 'label', at);
    this.text(o, 'desc', at);
    this.categories(o, at);
    if (typeof o.model !== 'string') this.fail(`${at}.model`, "must be a file name, or '' for none");
    if (o.model !== '') this.file(o, 'model', at);
    this.oneOf(o, 'modelFrame', at, o.key !== undefined || o.rotary !== undefined ? ['key'] : o.socket === undefined ? WALL_MODEL_FRAMES : ['socket']);
    if (o.thumb !== undefined) this.file(o, 'thumb', at);
    if (o.boardHeightMm !== undefined) this.num(o, 'boardHeightMm', at, 'positive');
    const mcuKind = o.kind === 'mcu';
    if (mcuKind) this.mcu(o.mcu, `${at}.mcu`);
    else if (o.mcu !== undefined) this.fail(`${at}.mcu`, 'is for kind mcu only');
    if (o.kind === 'keySwitch' && o.key === undefined) this.fail(`${at}.key`, 'is missing (kind keySwitch)');
    if (o.kind === 'keyRotary' && o.rotary === undefined) this.fail(`${at}.rotary`, 'is missing (kind keyRotary)');
    if (o.key !== undefined || o.rotary !== undefined) {
      const block = o.key !== undefined ? 'key' : 'rotary';
      // A rotary part is a part of the board too, in its default socket: it names the wall it lands on.
      for (const field of ['attach', 'mount', 'mounting', 'socket', 'faced', 'seatFaces', ...(block === 'key' ? ['landing', 'rotary'] : ['key'])]) {
        if (o[field] !== undefined) this.fail(`${at}.${field}`, `cannot be set with a ${block} block`);
      }
      if (block === 'key') this.key(o.key, o, `${at}.key`);
      else {
        this.oneOf(o, 'landing', at, PART_WALLS);
        this.rotary(o.rotary, o, `${at}.rotary`);
      }
      return;
    }
    if (o.mounting !== undefined) {
      if (o.mount === undefined) this.fail(`${at}.mounting`, 'is for a part with a mount (a rotary part flags each fit)');
      this.mounting(o.mounting, `${at}.mounting`);
    }
    if (o.seatFaces !== undefined) {
      if (o.mount === undefined || o.modelFrame !== 'mount') this.fail(`${at}.seatFaces`, "is for a part on a mount in the mount's frame (modelFrame mount)");
      this.seatFaces(o.seatFaces, `${at}.seatFaces`);
    }
    if (o.socket !== undefined) {
      if (o.attach !== undefined) this.fail(`${at}.attach`, 'cannot be set with a socket block');
      if (o.landing !== undefined) this.fail(`${at}.landing`, 'is for attach wall only');
      if (o.faced !== undefined) this.fail(`${at}.faced`, 'cannot be set with a socket block');
      this.socket(o.socket, o, `${at}.socket`);
      return;
    }
    if (o.attach === undefined) this.fail(`${at}.attach`, `is missing (one of ${ATTACH.join(', ')}), and so is a socket block`);
    this.oneOf(o, 'attach', at, ATTACH);
    if (CASE_ATTACH.includes(o.attach as string)) this.oneOf(o, 'landing', at, PART_WALLS);
    else if (o.landing !== undefined) this.fail(`${at}.landing`, 'is for attach wall, floor and plate only');
    // A PCB part (an MCU, or a part with no mount, soldered on a PCB) says how it may face; no other part does.
    if (mcuKind || o.attach === 'none') this.oneOf(o, 'faced', at, FACED);
    else if (o.faced !== undefined) this.fail(`${at}.faced`, 'is for a PCB part only (kind mcu, or attach none)');
    if (o.attach === 'none') {
      if (o.mount !== undefined) this.fail(`${at}.mount`, 'must be absent with attach none');
    } else {
      this.mount(o.mount, `${at}.mount`);
    }
    if (o.insert !== undefined) this.insert(o, at);
  }

  /** A heat insert (`PartFields.insert`): a wall part set in the faceplate by the plateThickness rule, naming a screw size
   * of the fastener card, whose band is the card's round bore (the nominal figure; the plate cuts it with the Export tab's
   * tolerance on it) and whose corner is half its width. */
  private insert(o: Obj, at: string): void {
    const insert = o.insert;
    if (!isObj(insert)) this.fail(`${at}.insert`, 'must be an object: screw');
    const spec = typeof insert.screw === 'string' ? SCREW_HARDWARE_SPECS[insert.screw as StandoffScrewSize] : undefined;
    if (!spec) this.fail(`${at}.insert.screw`, `must be a screw size of the fastener card (${Object.keys(SCREW_HARDWARE_SPECS).join(', ')})`);
    const mount = o.mount;
    const mounting = o.mounting;
    if (!CASE_ATTACH.includes(o.attach as string) || !isObj(mount) || !isObj(mounting) || mounting.rule !== 'plateThickness') {
      this.fail(`${at}.insert`, 'is for a part with attach wall, floor or plate, a mount and the mounting rule plateThickness');
    }
    const band = mount.band as Obj;
    const round = band.widthMm === spec.pilotDiameter && band.heightMm === spec.pilotDiameter && band.cornerMm === spec.pilotDiameter / 2;
    if (!round) this.fail(`${at}.mount.band`, `must be the ${spec.screwSize} insert's bore, ${spec.pilotDiameter} mm across, a circle (cornerMm ${spec.pilotDiameter / 2})`);
  }

  /** The folder's `part` block, whole; `undefined` where `raw` is absent. */
  read(raw: unknown): PartDeclaration | undefined {
    if (raw === undefined) return undefined;
    if (!isObj(raw)) this.fail('part', 'must be an object');
    this.text(raw, 'kind', 'part');
    this.text(raw, 'kindName', 'part');
    const variants = raw.variants;
    if (variants !== undefined) {
      if (!isObj(variants) || Object.keys(variants).length === 0) this.fail('part.variants', 'must be an object of at least one variant');
      for (const [key, v] of Object.entries(variants)) {
        if (!isObj(v)) this.fail(`part.variants.${key}`, 'must be an object');
        if (v.id !== key) this.fail(`part.variants.${key}.id`, `must be ${key}, the variant's key`);
        this.dropMissingThumb(v, `part.variants.${key}`);
      }
    }
    if (raw.variantsAre !== undefined) {
      if (variants === undefined) this.fail('part.variantsAre', 'is for a folder with variants');
      this.oneOf(raw, 'variantsAre', 'part', ['sizes', 'mountings']);
    }
    this.dropMissingThumb(raw, 'part');
    const part = raw as unknown as PartDeclaration;
    for (const resolved of resolvedPartsOf(part)) {
      this.option(resolved as unknown as Obj, resolved.variant === undefined ? 'part' : `part.variants.${resolved.variant}`);
    }
    return part;
  }
}

/** The `part` block `raw` of `<peripheralsDir>/<relPath>`'s `dimensions.json`, as parsed (`part`), with the missing
 * thumbnails it named (`thumbsMissing`, one line each, the `thumb` of each already taken off the block), or, where it is
 * not whole, why, naming the folder and the field (`leftOut`): the folder is then an entry with no part. */
export function readPart(peripheralsDir: string, relPath: string, raw: unknown): { part?: PartDeclaration; thumbsMissing: string[]; leftOut?: string } {
  const check = new PartCheck(path.join(peripheralsDir, relPath), relPath);
  try {
    const part = check.read(raw);
    return { part, thumbsMissing: check.thumbsMissing };
  } catch (err) {
    return { thumbsMissing: [], leftOut: err instanceof Error ? err.message : String(err) };
  }
}

/** The folders that declare a socket variant: its first declaration (the facts every folder of the variant agrees on) and the
 * folder that declared each switch it takes. */
interface SocketVariantSeen {
  relPath: string;
  fields: Obj;
  takenBy: Map<string, string>;
}

/** Records `part`, a socket of `entry`'s folder, in `seen` (by kind and id). A variant spans several folders for several
 * standards; it fails, naming both folders, where two take the same switch or disagree on a shared fact. */
function noteSocket(seen: Map<string, SocketVariantSeen>, entry: PeripheralCatalogEntry, part: ResolvedPart): void {
  const socket = part.socket as unknown as Obj;
  const fields: Obj = { label: part.label };
  for (const key of VARIANT_SHARED) if (key !== 'label') fields[key] = socket[key];
  const key = `${part.kind}:${part.id}`;
  let variant = seen.get(key);
  if (!variant) {
    variant = { relPath: entry.relPath, fields, takenBy: new Map() };
    seen.set(key, variant);
  }
  for (const field of VARIANT_SHARED) {
    if (variant.fields[field] !== fields[field]) {
      throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} ${field} (${String(fields[field])}) must agree with ${variant.relPath} (${String(variant.fields[field])})`);
    }
  }
  const takes = part.socket?.takes ?? [];
  if (takes.length === 0 && variant.relPath !== entry.relPath) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} is also declared by ${variant.relPath}`);
  for (const switchType of takes.length === 0 ? [''] : takes) {
    const held = variant.takenBy.get(switchType);
    if (held !== undefined) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} for ${switchType || 'no switch'} is also declared by ${held}`);
    variant.takenBy.set(switchType, entry.relPath);
  }
}

const CLEARANCE_FACES = ['sides', 'face', 'back', 'below', 'over'] as const;

/** A part that carries a box (every part but a key socket, an encoder socket and a key switch) declares its clearance, the
 * five figures of `box.clearanceMm`, in its folder's `dimensions.json` (the variant's own where it declares one). Where it
 * declares none, the line that says so (the part is kept, its box named missing where it is made); it fails, naming the
 * folder, where a figure is not a number of at least 0. */
function checkBoxClearance(entry: PeripheralCatalogEntry, option: ResolvedPart): string[] {
  if (option.socket || option.key) return [];
  const dims = entry.dimensions as Obj | undefined;
  const variants = dims?.variants;
  const own = option.variant !== undefined && isObj(variants) && isObj(variants[option.variant]) ? (variants[option.variant] as Obj) : undefined;
  const clearance = (isObj(own?.box) ? own.box.clearanceMm : undefined) ?? (isObj(dims?.box) ? dims.box.clearanceMm : undefined);
  const where = `${entry.relPath}/dimensions.json: part ${option.id}`;
  if (clearance === undefined) return [`${where} declares no box.clearanceMm (sides, face, back, below, over)`];
  if (!isObj(clearance) || !CLEARANCE_FACES.every((face) => isNum(clearance[face]) && clearance[face] >= 0)) {
    throw new Error(`${where}: box.clearanceMm must give ${CLEARANCE_FACES.join(', ')}, each a number not below 0`);
  }
  return [];
}

const WALL_FIT_FIGURES = ['landing', 'keepOutOver', 'blockOuterMargin'] as const;

/** The room a part on a wall keeps is a folder's own, `wall.fitMm` (the variant's `wall.fitMm` where it gives one): the
 * figures it gives are among `landing`, `keepOutOver` and `blockOuterMargin`, each a number not below 0. A folder that
 * leaves one out is not refused (the app takes a starting value for it); a figure declared and not whole fails the build,
 * naming the folder. */
function checkWallFit(entry: PeripheralCatalogEntry): void {
  const dims = entry.dimensions as Obj | undefined;
  const variants = isObj(dims?.variants) ? Object.entries(dims.variants) : [];
  for (const [name, holder] of [['', dims] as const, ...variants]) {
    if (!isObj(holder) || holder.wall === undefined) continue;
    const at = `${entry.relPath}/dimensions.json: ${name === '' ? '' : `variants.${name}.`}wall.fitMm`;
    const fit = isObj(holder.wall) ? holder.wall.fitMm : undefined;
    if (!isObj(fit) || Object.keys(fit).some((k) => !(WALL_FIT_FIGURES as readonly string[]).includes(k)) || Object.values(fit).some((v) => !isNum(v) || v < 0)) {
      throw new Error(`${at} must give only ${WALL_FIT_FIGURES.join(', ')}, each a number not below 0`);
    }
  }
}

/** A part whose cut a cutter makes declares its rounding once, in its folder's `dimensions.json`; where it declares none
 * the lines that say so are returned (the part is kept, its cut named missing where it is made; nothing is defaulted, a
 * square cut is a declared 0), and the folder fails, naming it, where the file contradicts itself:
 * - a PORT's cutter (`ports`: the variant's list where the ports are by variant): each port's profile in `portProfiles`
 *   with its `cornerMm` and `clearanceMm`, none below 0;
 * - a measured mouth's run (`portFacts`, a PCB part that declares no port): `portFacts.cornerMm`, the corner of its run's
 *   section, which fits the part's plan and its height;
 * - a wall mount's sleeve bore (a part with `attach: wall`, `floor` or `plate` and a mount set through its wall, not into it: `embedMm`
 *   absent): the band's corner (`bandCutCornerOf`);
 * - an encoder socket (kind `encoderSocket`), the mount of a rotary part: `socket.cutCornerMm`. */
function checkCutRounding(entry: PeripheralCatalogEntry, option: ResolvedPart): string[] {
  const where = `${entry.relPath}/dimensions.json: part ${option.id}`;
  if (option.socket) {
    const corner = (option.socket as unknown as Obj).cutCornerMm;
    if (option.kind !== 'encoderSocket') return [];
    if (!isNum(corner)) return [`${where} declares no rounding for its cut: socket.cutCornerMm (0 for a square cut)`];
    if (corner < 0) throw new Error(`${where}: socket.cutCornerMm must be a number not below 0`);
    return [];
  }
  if (option.key) return [];
  const lines: string[] = [];
  const dims: Obj = entry.dimensions ?? {};
  const declared = dims.portProfiles;
  const profiles: Obj = isObj(declared) ? declared : {};
  const byVariant = dims.ports;
  const ports = isObj(byVariant) && option.variant !== undefined ? byVariant[option.variant] : byVariant;
  for (const port of Array.isArray(ports) ? ports : []) {
    const named = isObj(port) ? port : {};
    const profile = typeof named.profile === 'string' ? profiles[named.profile] : undefined;
    if (!isObj(profile) || !isNum(profile.cornerMm) || profile.cornerMm < 0 || !isNum(profile.clearanceMm) || profile.clearanceMm < 0) {
      lines.push(`${where} declares no rounding for its port ${String(named.name)}: portProfiles.${String(named.profile)} needs cornerMm and clearanceMm, none below 0`);
    }
  }
  const facts = dims.portFacts;
  if (facts !== undefined) {
    const corner = isObj(facts) ? facts.cornerMm : undefined;
    if (!isNum(corner) || corner < 0) lines.push(`${where} declares no rounding for its run: portFacts.cornerMm (0 for a square cut)`);
    else {
      const box = dims.box;
      const plan = isObj(box) ? box.planMm : undefined;
      const min = isObj(plan) && isNumbers(plan.min, 2) ? plan.min : undefined;
      const max = isObj(plan) && isNumbers(plan.max, 2) ? plan.max : undefined;
      const height = dims.componentHeightMm;
      if (!min || !max || !isNum(height) || 2 * corner > Math.min(max[0] - min[0], max[1] - min[1], height)) {
        throw new Error(`${where}: portFacts.cornerMm ${corner} does not fit the part's plan and height (box.planMm, componentHeightMm)`);
      }
    }
  }
  if (option.attach !== undefined && CASE_ATTACH.includes(option.attach) && option.mount && option.mount.embedMm === undefined) {
    const corner = bandCutCornerOf(dims, option.mount.band);
    if ('refusal' in corner) {
      if (!corner.missing) throw new Error(`${where} ${corner.refusal}`);
      lines.push(`${where} ${corner.refusal}`);
    }
  }
  return lines;
}

/** Checks across the catalog: folders of one kind agree on `kindName`, no two options share an id (a socket variant may
 * span folders: the pair of its id and each switch it takes is what is unique), every box clearance and cut rounding a
 * part declares is whole (and any `wall.fitMm`, `checkWallFit`), and each category that holds a part has its image part among its own (`catalogCategoriesOf`).
 * Each entry whose part leaves a box clearance or a cut rounding undeclared carries the lines that say so
 * (`partFiguresMissing`). */
export function checkPartCatalog(catalog: Record<string, PeripheralCatalogEntry>): void {
  const kinds = new Map<string, { relPath: string; kindName: string }>();
  const ids = new Map<string, string>();
  const sockets = new Map<string, SocketVariantSeen>();
  for (const entry of Object.values(catalog)) {
    const part = entry.part;
    if (!part) continue;
    const first = kinds.get(part.kind);
    if (!first) kinds.set(part.kind, { relPath: entry.relPath, kindName: part.kindName });
    else if (first.kindName !== part.kindName) {
      throw new Error(`${entry.relPath}/dimensions.json: part.kindName (${part.kindName}) must agree with kind ${part.kind} in ${first.relPath} (${first.kindName})`);
    }
    checkWallFit(entry);
    const gaps: string[] = [];
    for (const option of resolvedPartsOf(part)) {
      gaps.push(...checkBoxClearance(entry, option), ...checkCutRounding(entry, option));
      if (option.socket) {
        noteSocket(sockets, entry, option);
        continue;
      }
      const held = ids.get(option.id);
      if (held !== undefined) throw new Error(`${entry.relPath}/dimensions.json: part id ${option.id} is also the id of ${held}`);
      ids.set(option.id, entry.relPath);
    }
    if (gaps.length > 0) entry.partFiguresMissing = gaps;
  }
  catalogCategoriesOf(Object.values(catalog));
}
