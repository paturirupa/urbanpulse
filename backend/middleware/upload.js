const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Ensure upload directories exist
const createUploadDirs = () => {
  const dirs = [
    process.env.UPLOAD_PATH || './uploads',
    `${process.env.UPLOAD_PATH || './uploads'}/images`,
    `${process.env.UPLOAD_PATH || './uploads'}/audio`
  ];
  
  dirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
};

createUploadDirs();

// Configure storage for different file types
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let uploadPath = process.env.UPLOAD_PATH || './uploads';
    
    if (file.fieldname === 'images') {
      uploadPath = path.join(uploadPath, 'images');
    } else if (file.fieldname === 'audio') {
      uploadPath = path.join(uploadPath, 'audio');
    }
    
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    // Generate unique filename with timestamp
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
  }
});

// File filter function
const fileFilter = (req, file, cb) => {
  const maxSize = parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024; // 5MB default
  
  // Check file size
  if (file.size > maxSize) {
    return cb(new Error(`File size exceeds ${maxSize / (1024 * 1024)}MB limit`), false);
  }
  
  // Check file type based on fieldname
  if (file.fieldname === 'images') {
    // Allow image files
    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (JPEG, PNG, GIF, WebP) are allowed'), false);
    }
  } else if (file.fieldname === 'audio') {
    // Allow audio files
    const allowedMimes = ['audio/wav', 'audio/mp3', 'audio/mpeg', 'audio/ogg', 'audio/webm'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only audio files (WAV, MP3, OGG, WebM) are allowed'), false);
    }
  } else {
    cb(new Error('Invalid file field'), false);
  }
};

// Configure multer
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024, // 5MB
    files: 10 // Maximum 10 files per request
  }
});

// Middleware for issue creation with file uploads
const uploadIssueFiles = upload.fields([
  { name: 'images', maxCount: 5 }, // Max 5 images
  { name: 'audio', maxCount: 1 }   // Max 1 audio file
]);

// Middleware for single image upload
const uploadSingleImage = upload.single('image');

// Middleware for single audio upload
const uploadSingleAudio = upload.single('audio');

// Error handling middleware for multer
const handleUploadError = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'File too large',
        error: `File size exceeds ${(parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024) / (1024 * 1024)}MB limit`
      });
    }
    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        success: false,
        message: 'Too many files',
        error: 'Maximum file count exceeded'
      });
    }
    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        success: false,
        message: 'Unexpected file field',
        error: 'Invalid file field name'
      });
    }
  }
  
  if (error.message.includes('Only image files')) {
    return res.status(400).json({
      success: false,
      message: 'Invalid file type',
      error: error.message
    });
  }
  
  if (error.message.includes('Only audio files')) {
    return res.status(400).json({
      success: false,
      message: 'Invalid file type',
      error: error.message
    });
  }
  
  return res.status(400).json({
    success: false,
    message: 'File upload error',
    error: error.message
  });
};

// Helper function to get file URL
const getFileUrl = (filename, type) => {
  const baseUrl = process.env.BASE_URL || 'http://localhost:5000';
  const uploadPath = process.env.UPLOAD_PATH || 'uploads';
  
  if (type === 'image') {
    return `${baseUrl}/${uploadPath}/images/${filename}`;
  } else if (type === 'audio') {
    return `${baseUrl}/${uploadPath}/audio/${filename}`;
  }
  
  return `${baseUrl}/${uploadPath}/${filename}`;
};

// Helper function to process uploaded files for issue creation
const processUploadedFiles = (files) => {
  const processedFiles = {
    images: [],
    audio: null
  };
  
  if (files.images) {
    processedFiles.images = files.images.map(file => ({
      url: getFileUrl(file.filename, 'image'),
      filename: file.filename,
      mimetype: file.mimetype,
      size: file.size,
      caption: '' // Can be set from form data
    }));
  }
  
  if (files.audio && files.audio.length > 0) {
    const audioFile = files.audio[0];
    processedFiles.audio = {
      url: getFileUrl(audioFile.filename, 'audio'),
      filename: audioFile.filename,
      mimetype: audioFile.mimetype,
      size: audioFile.size,
      transcription: '',
      transcriptionStatus: 'pending'
    };
  }
  
  return processedFiles;
};

module.exports = {
  uploadIssueFiles,
  uploadSingleImage,
  uploadSingleAudio,
  handleUploadError,
  getFileUrl,
  processUploadedFiles
}; 