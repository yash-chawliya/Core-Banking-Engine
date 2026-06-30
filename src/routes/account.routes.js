const express = require('express');
const accountController = require('../controllers/account.controller');

const router = express.Router();

router.post('/', accountController.createAccount);
router.get('/:id/statement', accountController.getStatement);

module.exports = router;
