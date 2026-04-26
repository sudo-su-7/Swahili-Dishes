'use strict';

const express = require('express');
const router = express.Router();
const menuController = require('../controllers/menuController');
const { protect, restrictTo } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');

// Public
router.get('/',            validate(schemas.pagination, 'query'), menuController.getAllItems);
router.get('/featured',                                           menuController.getFeatured);
router.get('/flash-sales',                                        menuController.getFlashSales);
router.get('/categories',                                         menuController.getCategories);
router.get('/:id',                                                menuController.getItem);

// Admin only
router.use(protect, restrictTo('admin', 'superadmin', 'manager'));
router.post('/',       validate(schemas.createMenuItem), menuController.createItem);
router.patch('/:id',   validate(schemas.createMenuItem), menuController.updateItem);
router.delete('/:id',                                    menuController.deleteItem);

module.exports = router;
