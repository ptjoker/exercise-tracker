const express = require('express')
const app = express()
const cors = require('cors')
const { Pool } = require('pg')
require('dotenv').config()

app.use(cors())
app.use(express.urlencoded({ extended: false }))
app.use(express.json())
app.use(express.static('public'))

// PostgreSQL connection pool
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('sslmode=require')
    ? { rejectUnauthorized: false }
    : false
})

// Initialize database schema on startup
async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      _id SERIAL PRIMARY KEY,
      username VARCHAR(255) UNIQUE NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS exercises (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(_id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      duration INTEGER NOT NULL,
      date DATE NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `)
  console.log('Database schema ready')
}

initDb().catch(err => {
  console.error('Failed to initialize database schema:', err)
  process.exit(1)
})

// Serve frontend
app.get('/', (req, res) => {
  res.sendFile(__dirname + '/views/index.html')
})

// POST /api/users — create a new user
app.post('/api/users', async (req, res) => {
  const { username } = req.body
  if (!username || !username.trim()) {
    return res.status(400).json({ error: 'username is required' })
  }
  try {
    const result = await pool.query(
      'INSERT INTO users (username) VALUES ($1) RETURNING _id, username',
      [username.trim()]
    )
    const user = result.rows[0]
    res.json({ username: user.username, _id: user._id.toString() })
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'username already taken' })
    }
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/users — list all users
app.get('/api/users', async (req, res) => {
  try {
    const result = await pool.query('SELECT _id, username FROM users ORDER BY _id')
    res.json(result.rows.map(u => ({ username: u.username, _id: u._id.toString() })))
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// POST /api/users/:_id/exercises — add an exercise
app.post('/api/users/:_id/exercises', async (req, res) => {
  const { _id } = req.params
  const { description, duration, date } = req.body

  if (!description || !duration) {
    return res.status(400).json({ error: 'description and duration are required' })
  }

  const parsedDuration = parseInt(duration)
  if (isNaN(parsedDuration) || parsedDuration <= 0) {
    return res.status(400).json({ error: 'duration must be a positive number' })
  }

  // Use provided date or today
  let exerciseDate
  if (date && date.trim()) {
    exerciseDate = new Date(date)
    if (isNaN(exerciseDate.getTime())) {
      return res.status(400).json({ error: 'Invalid date format' })
    }
  } else {
    exerciseDate = new Date()
  }

  try {
    // Look up user
    const userResult = await pool.query('SELECT _id, username FROM users WHERE _id = $1', [_id])
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' })
    }
    const user = userResult.rows[0]

    // Insert exercise
    await pool.query(
      'INSERT INTO exercises (user_id, description, duration, date) VALUES ($1, $2, $3, $4)',
      [user._id, description.trim(), parsedDuration, exerciseDate.toISOString().split('T')[0]]
    )

    res.json({
      _id: user._id.toString(),
      username: user.username,
      description: description.trim(),
      duration: parsedDuration,
      date: exerciseDate.toDateString()
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/users/:_id/logs — get exercise log
app.get('/api/users/:_id/logs', async (req, res) => {
  const { _id } = req.params
  const { from, to, limit } = req.query

  try {
    // Look up user
    const userResult = await pool.query('SELECT _id, username FROM users WHERE _id = $1', [_id])
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' })
    }
    const user = userResult.rows[0]

    // Build query with optional date filters
    let queryStr = 'SELECT description, duration, date FROM exercises WHERE user_id = $1'
    const params = [user._id]
    let paramIndex = 2

    if (from) {
      const fromDate = new Date(from)
      if (!isNaN(fromDate.getTime())) {
        queryStr += ` AND date >= $${paramIndex++}`
        params.push(fromDate.toISOString().split('T')[0])
      }
    }
    if (to) {
      const toDate = new Date(to)
      if (!isNaN(toDate.getTime())) {
        queryStr += ` AND date <= $${paramIndex++}`
        params.push(toDate.toISOString().split('T')[0])
      }
    }

    queryStr += ' ORDER BY date ASC'

    if (limit) {
      const parsedLimit = parseInt(limit)
      if (!isNaN(parsedLimit) && parsedLimit > 0) {
        queryStr += ` LIMIT $${paramIndex++}`
        params.push(parsedLimit)
      }
    }

    const exResult = await pool.query(queryStr, params)

    const log = exResult.rows.map(ex => ({
      description: ex.description,
      duration: ex.duration,
      date: new Date(ex.date).toDateString()
    }))

    res.json({
      _id: user._id.toString(),
      username: user.username,
      count: log.length,
      log
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

const listener = app.listen(process.env.PORT || 5000, () => {
  console.log('Your app is listening on port ' + listener.address().port)
})
