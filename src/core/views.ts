import type { MjData, MjModel } from './mujoco.ts';

/*
 * Every read of `data.qpos` through the bindings builds a new typed array, and every cached array goes
 * dead (length 0) when WASM memory grows. These wrappers cache the arrays and replace them when that
 * happens, so `sim.data.qpos[i]` is allocation-free and always valid.
 */
const DATA_F64 = [
  'act', 'actuator_force', 'actuator_length', 'actuator_velocity', 'cfrc_ext', 'ctrl', 'cvel', 'energy', 'flexvert_xpos',
  'geom_xmat', 'geom_xpos', 'geom_xquat', 'mocap_pos', 'mocap_quat', 'qacc', 'qfrc_actuator', 'qfrc_applied', 'qfrc_bias',
  'qfrc_constraint', 'qfrc_passive', 'qpos', 'qvel', 'sensordata', 'site_xmat', 'site_xpos', 'site_xquat', 'subtree_com',
  'ten_length', 'ten_velocity', 'wrap_xpos', 'xanchor', 'xaxis', 'xfrc_applied', 'ximat', 'xipos', 'xmat', 'xpos', 'xquat',
] as const;
const DATA_I32 = ['ten_wrapadr', 'ten_wrapnum', 'wrap_obj'] as const;
const DATA_U8 = ['eq_active', 'arena'] as const;

const MODEL_F64 = [
  'actuator_biasprm', 'actuator_ctrlrange', 'actuator_forcerange', 'actuator_gainprm', 'actuator_gear', 'body_gravcomp',
  'body_inertia', 'body_invweight0', 'body_ipos', 'body_iquat', 'body_mass', 'body_pos', 'body_quat', 'body_subtreemass',
  'dof_armature', 'dof_damping', 'dof_frictionloss', 'eq_data', 'eq_solref', 'geom_friction', 'geom_pos', 'geom_quat',
  'geom_size', 'geom_solref', 'hfield_size', 'jnt_axis', 'jnt_pos', 'jnt_range', 'jnt_stiffness', 'qpos0', 'qpos_spring',
  'site_pos', 'site_quat', 'site_size', 'tendon_damping', 'tendon_lengthspring', 'tendon_range', 'tendon_stiffness', 'tendon_width',
] as const;
const MODEL_F32 = ['geom_rgba', 'hfield_data', 'mat_rgba', 'mesh_normal', 'mesh_vert', 'tendon_rgba', 'flex_rgba'] as const;
const MODEL_I32 = [
  'actuator_ctrladr', 'actuator_outadr', 'body_dofadr', 'body_geomadr', 'body_geomnum', 'body_jntadr', 'body_jntnum', 'body_mocapid',
  'body_parentid', 'body_rootid', 'body_weldid', 'eq_obj1id', 'eq_obj2id', 'eq_objtype', 'eq_type',
  'flex_dim', 'flex_elem', 'flex_elemadr', 'flex_elemdataadr', 'flex_elemnum',
  'flex_matid', 'flex_shell', 'flex_shelldataadr', 'flex_shellnum', 'flex_vertadr', 'flex_vertnum', 'geom_bodyid', 'geom_dataid',
  'geom_group', 'geom_matid', 'geom_type', 'hfield_adr', 'hfield_ncol', 'hfield_nrow', 'jnt_bodyid', 'jnt_dofadr', 'jnt_qposadr',
  'jnt_type', 'mesh_face', 'mesh_faceadr', 'mesh_facenormal', 'mesh_facenum', 'mesh_normaladr', 'mesh_vertadr', 'mesh_vertnum', 'sensor_adr',
  'sensor_dim', 'site_bodyid', 'tendon_group', 'tendon_matid', 'wrap_type',
] as const;

type Fields<F64 extends string, F32 extends string, I32 extends string, U8 extends string> = { readonly [K in F64]: Float64Array } & {
  readonly [K in F32]: Float32Array;
} & { readonly [K in I32]: Int32Array } & { readonly [K in U8]: Uint8Array };

export type DataViews = Fields<(typeof DATA_F64)[number], never, (typeof DATA_I32)[number], (typeof DATA_U8)[number]>;
export type ModelViews = Fields<(typeof MODEL_F64)[number], (typeof MODEL_F32)[number], (typeof MODEL_I32)[number], never>;

type View = Float64Array | Float32Array | Int32Array | Uint8Array;

function cachedViews(source: object, fields: readonly string[], sentinel: () => View): object {
  let alive = sentinel(), age = 0;
  const out = {};
  for (const field of fields) {
    // One closure per field: these are read hundreds of times in every step.
    let view: View | undefined, viewAge = -1;
    Object.defineProperty(out, field, {
      enumerable: true,
      get() {
        if (alive.length === 0) {
          alive = sentinel();
          age++;
        }
        if (viewAge !== age) {
          view = (source as Record<string, View>)[field];
          viewAge = age;
        }
        return view;
      },
    });
  }
  return out;
}

// xpos and body_pos are never empty (the world body is always there), so length 0 means "detached".
export const dataViews = (data: MjData) => cachedViews(data, [...DATA_F64, ...DATA_I32, ...DATA_U8], () => data.xpos) as DataViews;
export const modelViews = (model: MjModel) =>
  cachedViews(model, [...MODEL_F64, ...MODEL_F32, ...MODEL_I32], () => model.body_pos) as ModelViews;
