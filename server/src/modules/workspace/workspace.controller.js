import { sendSuccess } from '../../utils/response.js';
import {
  cloneWorkspace,
  createWorkspace,
  deleteWorkspace,
  getWorkspaceDetail,
  listWorkspaces,
  updateWorkspace,
} from './workspace.service.js';

export async function listWorkspacesController(req, res, next) {
  try {
    const data = await listWorkspaces(req.user.id);
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function createWorkspaceController(req, res, next) {
  try {
    const workspace = await createWorkspace({
      userId: req.user.id,
      ...req.body,
    });
    return sendSuccess(res, 201, workspace);
  } catch (err) {
    return next(err);
  }
}

export async function getWorkspaceDetailController(req, res, next) {
  try {
    const workspace = await getWorkspaceDetail({
      userId: req.user.id,
      workspaceId: req.params.workspaceId,
    });
    return sendSuccess(res, 200, workspace);
  } catch (err) {
    return next(err);
  }
}

export async function updateWorkspaceController(req, res, next) {
  try {
    const workspace = await updateWorkspace({
      userId: req.user.id,
      workspaceId: req.params.workspaceId,
      ...req.body,
    });
    return sendSuccess(res, 200, workspace);
  } catch (err) {
    return next(err);
  }
}

export async function cloneWorkspaceController(req, res, next) {
  try {
    const workspace = await cloneWorkspace({
      userId: req.user.id,
      workspaceId: req.params.workspaceId,
      ...req.body,
    });
    return sendSuccess(res, 201, workspace);
  } catch (err) {
    return next(err);
  }
}

export async function deleteWorkspaceController(req, res, next) {
  try {
    const force = req.query.force === 'true';
    await deleteWorkspace({
      userId: req.user.id,
      workspaceId: req.params.workspaceId,
      force,
    });
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}
