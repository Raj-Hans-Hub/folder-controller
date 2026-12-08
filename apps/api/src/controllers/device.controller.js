import { asyncHandler } from '../utils/asyncHandler.js';
import * as deviceService from '../services/device.service.js';

export const createToken = asyncHandler(async (req, res) => {
  const result = await deviceService.createRegistrationToken({
    userId: req.user._id.toString()
  });
  res.status(201).json({ success: true, data: result });
});

export const listDevices = asyncHandler(async (req, res) => {
  const devices = await deviceService.listDevices({
    userId: req.user._id.toString()
  });
  res.status(200).json({ success: true, data: { devices } });
});

export const getDevice = asyncHandler(async (req, res) => {
  const device = await deviceService.getDevice({
    userId: req.user._id.toString(),
    deviceId: req.params.deviceId
  });
  res.status(200).json({ success: true, data: { device } });
});

export const renameDevice = asyncHandler(async (req, res) => {
  const device = await deviceService.renameDevice({
    userId: req.user._id.toString(),
    deviceId: req.params.deviceId,
    newName: req.body.deviceName
  });
  res.status(200).json({ success: true, data: { device } });
});

export const deleteDevice = asyncHandler(async (req, res) => {
  const result = await deviceService.deleteDevice({
    userId: req.user._id.toString(),
    deviceId: req.params.deviceId
  });
  res.status(200).json({ success: true, data: result });
});