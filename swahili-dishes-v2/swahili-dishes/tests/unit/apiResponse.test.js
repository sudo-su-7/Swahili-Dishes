'use strict';

const ApiResponse = require('../../src/utils/apiResponse');

describe('ApiResponse', () => {
  const mockRes = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json   = jest.fn().mockReturnValue(res);
    return res;
  };

  test('success returns 200 with success:true', () => {
    const res = mockRes();
    ApiResponse.success(res, { item: 'test' }, 'Done');
    expect(res.status).toHaveBeenCalledWith(200);
    const payload = res.json.mock.calls[0][0];
    expect(payload.success).toBe(true);
    expect(payload.data).toEqual({ item: 'test' });
    expect(payload.message).toBe('Done');
    expect(payload.timestamp).toBeDefined();
  });

  test('created returns 201', () => {
    const res = mockRes();
    ApiResponse.created(res, { id: '1' });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls[0][0].success).toBe(true);
  });

  test('error returns correct status and success:false', () => {
    const res = mockRes();
    ApiResponse.error(res, 'Something broke', 500);
    expect(res.status).toHaveBeenCalledWith(500);
    const payload = res.json.mock.calls[0][0];
    expect(payload.success).toBe(false);
    expect(payload.message).toBe('Something broke');
  });

  test('unauthorized returns 401', () => {
    const res = mockRes();
    ApiResponse.unauthorized(res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  test('forbidden returns 403', () => {
    const res = mockRes();
    ApiResponse.forbidden(res, 'No access');
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json.mock.calls[0][0].message).toBe('No access');
  });

  test('notFound returns 404', () => {
    const res = mockRes();
    ApiResponse.notFound(res, 'Item missing');
    expect(res.status).toHaveBeenCalledWith(404);
  });

  test('validationError returns 422 with errors array', () => {
    const res = mockRes();
    const errors = [{ field: 'email', message: 'Invalid email' }];
    ApiResponse.validationError(res, errors);
    expect(res.status).toHaveBeenCalledWith(422);
    const payload = res.json.mock.calls[0][0];
    expect(payload.errors).toEqual(errors);
    expect(payload.success).toBe(false);
  });

  test('paginated includes pagination object', () => {
    const res = mockRes();
    const pag = { page: 1, limit: 20, total: 100, pages: 5 };
    ApiResponse.paginated(res, [], pag, 'Listed');
    const payload = res.json.mock.calls[0][0];
    expect(payload.pagination).toEqual(pag);
    expect(payload.success).toBe(true);
  });

  test('tooMany returns 429', () => {
    const res = mockRes();
    ApiResponse.tooMany(res);
    expect(res.status).toHaveBeenCalledWith(429);
  });
});
