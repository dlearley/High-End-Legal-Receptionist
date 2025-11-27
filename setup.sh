#!/bin/bash

echo "🏛️  LuxeFront Legal Intake System Setup"
echo "======================================="
echo

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 16+ first."
    echo "   Visit: https://nodejs.org/"
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 16 ]; then
    echo "❌ Node.js version 16+ is required. Current version: $(node -v)"
    exit 1
fi

echo "✅ Node.js $(node -v) detected"

# Check if npm is installed
if ! command -v npm &> /dev/null; then
    echo "❌ npm is not installed."
    exit 1
fi

echo "✅ npm $(npm -v) detected"
echo

# Install dependencies
echo "📦 Installing dependencies..."
npm install

if [ $? -ne 0 ]; then
    echo "❌ Failed to install dependencies"
    exit 1
fi

echo "✅ Dependencies installed successfully"
echo

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env file from template..."
    cp .env.example .env
    echo "✅ .env file created"
    echo
    echo "⚠️  IMPORTANT: Please edit .env file and add your OpenAI API key:"
    echo "   OPENAI_API_KEY=your_openai_api_key_here"
    echo
else
    echo "✅ .env file already exists"
    echo
fi

# Create necessary directories
echo "📁 Creating necessary directories..."
mkdir -p data logs
echo "✅ Directories created"
echo

# Check if OpenAI API key is configured
if grep -q "your_openai_api_key_here" .env; then
    echo "⚠️  OpenAI API key not configured in .env file"
    echo "   Please add your API key to enable AI functionality"
    echo
else
    echo "✅ OpenAI API key appears to be configured"
    echo
fi

echo "🚀 Setup completed successfully!"
echo
echo "Next steps:"
echo "1. Configure your OpenAI API key in .env (if not done)"
echo "2. Start the development server: npm run dev"
echo "3. Test the system: node examples/test-system.js"
echo "4. View API documentation: docs/API.md"
echo
echo "Server will be available at: http://localhost:3000"
echo