import * as departmentService from './department.service.js';

export async function listDepartments(req, res) {
  const all = req.query.all === '1' || req.query.all === 'true';
  res.json(await departmentService.listDepartments({ all }));
}

export async function createDepartment(req, res) {
  res.status(201).json(await departmentService.createDepartment(req.body));
}

export async function updateDepartment(req, res) {
  res.json(await departmentService.updateDepartment(req.params.id, req.body));
}

export async function deleteDepartment(req, res) {
  await departmentService.deleteDepartment(req.params.id);
  res.json({ success: true, message: 'Department deleted successfully' });
}
